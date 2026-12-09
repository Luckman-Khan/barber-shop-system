from dataclasses import dataclass
from datetime import date, datetime, time, timedelta, timezone
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import Select, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.entities import Appointment, Service, StaffProfile, StaffSchedule
from app.models.enums import AppointmentStatus

IST = ZoneInfo("Asia/Kolkata")
MAX_BOOKING_DAYS = 6  # Today + up to 6 days ahead (7 days total)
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


def expand_slots(open_ranges: list[TimeRange], duration: timedelta) -> list[TimeRange]:
    slots: list[TimeRange] = []
    for open_range in open_ranges:
        cursor = open_range.start
        while cursor + duration <= open_range.end:
            slots.append(TimeRange(cursor, cursor + duration))
            cursor += duration
    return slots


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
    db: AsyncSession, *, staff_id: UUID, service_id: UUID | None, target_date: date
) -> list[TimeRange]:
    today = current_ist_date()
    max_date = today + timedelta(days=MAX_BOOKING_DAYS)
    if target_date < today or target_date > max_date:
        raise HTTPException(
            status_code=400,
            detail=f"Bookings can only be scheduled between today ({today}) and {max_date} (next 6 days).",
        )

    service = await get_service_or_404(db, service_id)
    await get_staff_or_404(db, staff_id)

    day_start = datetime.combine(target_date, time.min, tzinfo=IST).astimezone(timezone.utc)
    day_end = day_start + timedelta(days=1)
    schedules = (
        await db.scalars(
            select(StaffSchedule).where(
                StaffSchedule.staff_id == staff_id,
                StaffSchedule.day_of_week == target_date.weekday(),
            )
        )
    ).all()

    working_ranges = [
        TimeRange(combine_ist(target_date, schedule.start_time), combine_ist(target_date, schedule.end_time))
        for schedule in schedules
        if not schedule.is_off and schedule.start_time < schedule.end_time
    ]
    break_ranges = [
        TimeRange(combine_ist(target_date, schedule.start_time), combine_ist(target_date, schedule.end_time))
        for schedule in schedules
        if schedule.is_off and schedule.start_time < schedule.end_time
    ]
    if not working_ranges:
        return []

    appointments = (
        await db.scalars(
            appointment_overlap_query(staff_id, day_start, day_end).order_by(Appointment.start_time)
        )
    ).all()
    blockers = break_ranges + [
        TimeRange(ensure_utc(appointment.start_time), ensure_utc(appointment.end_time))
        for appointment in appointments
    ]

    # If target date is today, block past time in UTC/IST
    now_utc = datetime.now(timezone.utc)
    if target_date == today:
        blockers.append(TimeRange(day_start, now_utc))

    open_ranges = subtract_many(working_ranges, blockers)
    return expand_slots(open_ranges, timedelta(minutes=service.duration_minutes))


async def assert_booking_slot_available(
    db: AsyncSession, *, staff_id: UUID, start_time: datetime, end_time: datetime
) -> None:
    now_utc = datetime.now(timezone.utc)
    if start_time < now_utc:
        raise HTTPException(status_code=400, detail="Cannot book an appointment in the past")

    today = current_ist_date()
    max_date = today + timedelta(days=MAX_BOOKING_DAYS)
    slot_date = start_time.astimezone(IST).date()
    if slot_date < today or slot_date > max_date:
        raise HTTPException(
            status_code=400,
            detail=f"Appointments can only be made up to the next 6 days (until {max_date})",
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

