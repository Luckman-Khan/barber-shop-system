from dataclasses import dataclass
from datetime import date, datetime, time, timedelta, timezone
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import Select, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.entities import Appointment, Service, ShopSettingsModel, StaffProfile, StaffSchedule
from app.models.enums import AppointmentStatus

IST = ZoneInfo("Asia/Kolkata")
MAX_BOOKING_DAYS = 0  # Today only
PENDING_EXPIRY_MINUTES = 10
BLOCKING_STATUSES = (
    AppointmentStatus.PENDING,
    AppointmentStatus.CONFIRMED,
    AppointmentStatus.COMPLETED,
)


@dataclass(frozen=True)
class TimeRange:
    start: datetime
    end: datetime

    def overlaps(self, other: "TimeRange") -> bool:
        return self.start < other.end and other.start < self.end


def current_ist_time() -> datetime:
    return datetime.now(IST)


def current_ist_date() -> date:
    return current_ist_time().date()


def ensure_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def combine_ist(day: date, value: time) -> datetime:
    return datetime.combine(day, value, tzinfo=IST).astimezone(timezone.utc)


def subtract_range(source: TimeRange, blocker: TimeRange) -> list[TimeRange]:
    if not source.overlaps(blocker):
        return [source]

    remaining: list[TimeRange] = []
    if blocker.start > source.start:
        remaining.append(TimeRange(source.start, min(blocker.start, source.end)))
    if blocker.end < source.end:
        remaining.append(TimeRange(max(blocker.end, source.start), source.end))
    return [item for item in remaining if item.start < item.end]


def subtract_many(open_ranges: list[TimeRange], blockers: list[TimeRange]) -> list[TimeRange]:
    ranges = open_ranges
    for blocker in blockers:
        next_ranges: list[TimeRange] = []
        for open_range in ranges:
            next_ranges.extend(subtract_range(open_range, blocker))
        ranges = next_ranges
    return ranges


def expand_slots(
    open_ranges: list[TimeRange], duration: timedelta, step: timedelta | None = None
) -> list[TimeRange]:
    increment = step or duration
    slots: list[TimeRange] = []
    for open_range in open_ranges:
        cursor = open_range.start
        while cursor + duration <= open_range.end:
            slots.append(TimeRange(cursor, cursor + duration))
            cursor += increment
    return slots


def parse_hhmm(value: str, fallback: time) -> time:
    try:
        hour_str, min_str = value.split(":")
        return time(int(hour_str), int(min_str))
    except (ValueError, TypeError):
        return fallback


async def get_or_create_shop_settings(db: AsyncSession) -> ShopSettingsModel:
    settings = await db.scalar(select(ShopSettingsModel).where(ShopSettingsModel.id == 1))
    if settings is None:
        settings = ShopSettingsModel(id=1)
        db.add(settings)
        await db.flush()
    return settings


def resolve_shop_window(
    settings: ShopSettingsModel, now_utc: datetime | None = None
) -> tuple[bool, datetime | None, datetime | None]:
    now = now_utc or datetime.now(timezone.utc)
    if settings.shop_opened_at is None:
        return False, None, None

    opened_at = ensure_utc(settings.shop_opened_at)
    if settings.shop_closed_at is not None:
        closed_at = ensure_utc(settings.shop_closed_at)
        if closed_at >= opened_at:
            return False, opened_at, closed_at

    if settings.planned_close_at is not None:
        planned = ensure_utc(settings.planned_close_at)
        if now >= planned:
            return False, opened_at, planned
        return True, opened_at, planned

    default_close = opened_at + timedelta(hours=12)
    if now >= default_close:
        return False, opened_at, default_close
    return True, opened_at, default_close


def parse_planned_close_hhmm(reference_utc: datetime, close_hhmm: str) -> datetime:
    close_t = parse_hhmm(close_hhmm, time(21, 0))
    ref_ist = reference_utc.astimezone(IST)
    candidate_ist = datetime.combine(ref_ist.date(), close_t, tzinfo=IST)
    if candidate_ist <= ref_ist:
        raise HTTPException(
            status_code=400,
            detail="Closing time must be later today (in the future).",
        )
    return candidate_ist.astimezone(timezone.utc)


CONSULTATION_SERVICE_ID = UUID("00000000-0000-4000-8000-00000000FFFE")
WALK_IN_SERVICE_ID = UUID("00000000-0000-4000-8000-00000000FFFF")


async def get_or_create_special_service(
    db: AsyncSession, service_id: UUID, name: str, description: str
) -> Service:
    service = await db.scalar(select(Service).where(Service.id == service_id))
    if service is None:
        service = Service(
            id=service_id,
            name=name,
            duration_minutes=30,
            price=0,
            description=description,
            is_active=False,
        )
        db.add(service)
        await db.flush()
    return service


async def get_service_or_404(db: AsyncSession, service_id: UUID | None) -> Service:
    if service_id is None or service_id == CONSULTATION_SERVICE_ID:
        return await get_or_create_special_service(
            db,
            CONSULTATION_SERVICE_ID,
            "Consultation — Discuss with Barber",
            "Open consultation slot. Discuss desired hairstyle with the barber at the shop.",
        )
    service = await db.scalar(
        select(Service).where(Service.id == service_id, Service.is_active.is_(True))
    )
    if service is None:
        raise HTTPException(status_code=404, detail="Service not found")
    return service


async def get_staff_or_404(db: AsyncSession, staff_id: UUID) -> StaffProfile:
    staff = await db.scalar(
        select(StaffProfile).where(StaffProfile.id == staff_id, StaffProfile.is_active.is_(True))
    )
    if staff is None:
        raise HTTPException(status_code=404, detail="Staff member not found")
    return staff


async def expire_stale_pending_appointments(db: AsyncSession) -> int:
    cutoff = datetime.now(timezone.utc) - timedelta(minutes=PENDING_EXPIRY_MINUTES)
    result = await db.execute(
        update(Appointment)
        .where(
            Appointment.status == AppointmentStatus.PENDING,
            Appointment.created_at < cutoff,
        )
        .values(status=AppointmentStatus.CANCELLED, action_token=None)
    )
    return result.rowcount or 0


def appointment_overlap_query(
    staff_id: UUID, start_time: datetime, end_time: datetime
) -> Select[tuple[Appointment]]:
    return select(Appointment).where(
        Appointment.staff_id == staff_id,
        Appointment.status.in_(BLOCKING_STATUSES),
        Appointment.start_time < end_time,
        Appointment.end_time > start_time,
    )


async def calculate_availability(
    db: AsyncSession,
    *,
    staff_id: UUID,
    service_id: UUID | None,
    target_date: date,
    duration_minutes_override: int | None = None,
) -> list[TimeRange]:
    if await expire_stale_pending_appointments(db) > 0:
        await db.commit()

    today = current_ist_date()
    max_date = today + timedelta(days=MAX_BOOKING_DAYS)
    if target_date < today or target_date > max_date:
        raise HTTPException(
            status_code=400,
            detail=f"Bookings are only available for today ({today}).",
        )

    service = await get_service_or_404(db, service_id)
    staff = await get_staff_or_404(db, staff_id)
    if target_date == today and (staff.checked_in_date != today or staff.checked_out_date == today):
        return []
    shop_settings = await get_or_create_shop_settings(db)
    now_utc = datetime.now(timezone.utc)
    is_open, opened_at, effective_close = resolve_shop_window(shop_settings, now_utc)
    if not is_open or opened_at is None or effective_close is None:
        return []

    day_start = datetime.combine(target_date, time.min, tzinfo=IST).astimezone(timezone.utc)
    day_end = day_start + timedelta(days=1)

    working_ranges = [TimeRange(opened_at, effective_close)]
    break_ranges: list[TimeRange] = []
    if shop_settings.lunch_enabled:
        lunch_start_t = parse_hhmm(shop_settings.lunch_start, time(13, 0))
        lunch_end_t = parse_hhmm(shop_settings.lunch_end, time(13, 30))
        if lunch_start_t < lunch_end_t:
            break_ranges.append(
                TimeRange(combine_ist(target_date, lunch_start_t), combine_ist(target_date, lunch_end_t))
            )

    query_start = min(day_start, opened_at)
    query_end = max(day_end, effective_close)
    appointments = (
        await db.scalars(
            appointment_overlap_query(staff_id, query_start, query_end).order_by(Appointment.start_time)
        )
    ).all()
    blockers = break_ranges + [
        TimeRange(ensure_utc(appointment.start_time), ensure_utc(appointment.end_time))
        for appointment in appointments
    ]

    # If target date is today, block past time in UTC/IST
    if target_date == today:
        blockers.append(TimeRange(query_start, now_utc))

    open_ranges = subtract_many(working_ranges, blockers)
    duration = timedelta(minutes=duration_minutes_override or service.duration_minutes)
    step_minutes = shop_settings.slot_duration_minutes or 30
    step = timedelta(minutes=step_minutes)

    slots: list[TimeRange] = []

    if target_date == today:
        # Step dynamically from current IST time (rounded up to next 5-min mark)
        # so every subsequent slot stays spaced by `step_minutes` (default 30 min).
        now_ist = now_utc.astimezone(IST).replace(second=0, microsecond=0)
        rem = now_ist.minute % 5
        add_mins = 5 - rem if rem != 0 else 5
        cursor = (now_ist + timedelta(minutes=add_mins)).astimezone(timezone.utc)
        while cursor + duration <= effective_close:
            slot_end = cursor + duration
            if any(r.start <= cursor and slot_end <= r.end for r in open_ranges):
                slots.append(TimeRange(cursor, slot_end))
            cursor += step
    else:
        grid_cursor = day_start
        while grid_cursor < opened_at:
            grid_cursor += step
        while grid_cursor + duration <= effective_close:
            grid_end = grid_cursor + duration
            if any(r.start <= grid_cursor and grid_end <= r.end for r in open_ranges):
                slots.append(TimeRange(grid_cursor, grid_end))
            grid_cursor += step

    return slots


async def assert_booking_slot_available(
    db: AsyncSession, *, staff_id: UUID, start_time: datetime, end_time: datetime
) -> None:
    now_utc = datetime.now(timezone.utc)
    # 5-minute grace window so a slot picked just before the minute turns still confirms
    if start_time < now_utc - timedelta(minutes=5):
        raise HTTPException(status_code=400, detail="Cannot book an appointment in the past")

    today = current_ist_date()
    max_date = today + timedelta(days=MAX_BOOKING_DAYS)
    slot_date = start_time.astimezone(IST).date()
    if slot_date < today or slot_date > max_date:
        raise HTTPException(
            status_code=400,
            detail=f"Bookings are only available for today ({today}).",
        )

    overlaps = (
        await db.scalars(
            appointment_overlap_query(staff_id, start_time, end_time)
            .with_for_update()
            .limit(1)
        )
    ).first()
    if overlaps:
        raise HTTPException(status_code=409, detail="Selected time slot is no longer available or already completed")

