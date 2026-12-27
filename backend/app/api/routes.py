from datetime import date, datetime, time, timedelta, timezone
import hashlib
import hmac
import secrets
from uuid import UUID, uuid4

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import delete, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import selectinload

from app.core.config import get_settings
from app.core.events import event_hub
from app.core.google_auth import verify_google_id_token
from app.core.rate_limit import rate_limit, rate_limiter
from app.core.security import (
    create_access_token,
    get_optional_current_user,
    hash_pin,
    require_roles,
    verify_pin,
)
from app.db.session import get_db
from app.models.entities import Appointment, PushSubscription, Service, ShopSettingsModel, StaffProfile, StaffSchedule, User
from app.models.enums import AppointmentStatus, UserRole
from app.schemas.api import (
    ActionResponse,
    AppointmentRead,
    AppointmentStatusUpdate,
    AvailabilitySlot,
    BookingCreate,
    CustomerCancelRequest,
    DailyScheduleResponse,
    DeviceBookingsLookup,
    GoogleLoginRequest,
    LunchBreakSchema,
    ManualBusyCreate,
    ServiceCreate,
    ServiceRead,
    ServiceUpdate,
    ShopCloseTimeRequest,
    ShopOpenRequest,
    ShopSettingsSchema,
    StaffCreate,
    StaffInviteResponse,
    StaffRead,
    StaffTimelineRead,
    StaffTimelinesResponse,
    StaffUpdate,
    StaffScheduleCreate,
    StaffScheduleRead,
    TimelineSlotRead,
    TokenResponse,
    PINLogin,
    PINSetup,
    PINStatusResponse,
    PushSubscribeRequest,
    PushTestRequest,
    PushUnsubscribeRequest,
    VapidPublicKeyResponse,
    normalize_indian_mobile_number,
)
from app.services.availability import (
    IST,
    WALK_IN_SERVICE_ID,
    assert_booking_slot_available,
    build_staff_timeline_slots,
    calculate_availability,
    current_ist_date,
    ensure_utc,
    expire_stale_pending_appointments,
    get_or_create_shop_settings,
    get_or_create_special_service,
    get_service_or_404,
    get_staff_or_404,
    parse_planned_close_hhmm,
    resolve_shop_window,
)
from app.services.notifications import notification_service


router = APIRouter()


def _hash_token(raw: str) -> str:
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _format_ist_time(dt: datetime) -> str:
    return ensure_utc(dt).astimezone(IST).strftime("%I:%M %p").lstrip("0")


def _appointment_service_summary(appointment: Appointment) -> str:
    if getattr(appointment, "services", None):
        return " + ".join(s.name for s in appointment.services)
    return appointment.service.name


def _issue_invite_code(user: User) -> tuple[str, datetime]:
    code = f"{secrets.randbelow(1_000_000):06d}"
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=10)
    user.pin_invite_token_hash = _hash_token(code)
    user.pin_invite_expires_at = expires_at
    return code, expires_at


def _serialize_shop_settings(settings: ShopSettingsModel) -> ShopSettingsSchema:
    now_utc = datetime.now(timezone.utc)
    is_open, opened_at, effective_close = resolve_shop_window(settings, now_utc)
    return ShopSettingsSchema(
        shop_name=settings.shop_name,
        open_time=settings.open_time,
        close_time=settings.close_time,
        closed_days=list(settings.closed_days or []),
        lunch_break=LunchBreakSchema(
            enabled=settings.lunch_enabled,
            start_time=settings.lunch_start,
            end_time=settings.lunch_end,
        ),
        slot_duration_minutes=settings.slot_duration_minutes,
        buffer_minutes=settings.buffer_minutes or 0,
        pending_expiry_minutes=settings.pending_expiry_minutes or 10,
        require_google_for_booking=bool(settings.require_google_for_booking),
        is_shop_open=is_open,
        shop_opened_at=opened_at,
        effective_close_at=effective_close,
        planned_close_at=ensure_utc(settings.planned_close_at) if settings.planned_close_at else None,
        server_time=now_utc,
    )


@router.get("/events/stream")
async def stream_events() -> StreamingResponse:
    return StreamingResponse(
        event_hub.subscribe(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/settings", response_model=ShopSettingsSchema)
async def get_shop_settings(db: AsyncSession = Depends(get_db)) -> ShopSettingsSchema:
    settings = await get_or_create_shop_settings(db)
    await db.commit()
    return _serialize_shop_settings(settings)


@router.put("/admin/settings", response_model=ShopSettingsSchema)
async def update_shop_settings(
    payload: ShopSettingsSchema,
    _: User = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ShopSettingsSchema:
    settings = await get_or_create_shop_settings(db)
    settings.shop_name = payload.shop_name.strip()
    settings.open_time = payload.open_time
    settings.close_time = payload.close_time
    settings.closed_days = list(payload.closed_days)
    settings.lunch_enabled = payload.lunch_break.enabled
    settings.lunch_start = payload.lunch_break.start_time
    settings.lunch_end = payload.lunch_break.end_time
    settings.slot_duration_minutes = payload.slot_duration_minutes
    settings.buffer_minutes = payload.buffer_minutes
    settings.pending_expiry_minutes = payload.pending_expiry_minutes
    settings.require_google_for_booking = payload.require_google_for_booking
    await db.commit()
    await event_hub.publish("shop_status_changed")
    return _serialize_shop_settings(settings)


@router.post("/admin/shop/open", response_model=ShopSettingsSchema)
async def open_shop(
    payload: ShopOpenRequest | None = None,
    _: User = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ShopSettingsSchema:
    settings = await get_or_create_shop_settings(db)
    now_utc = datetime.now(timezone.utc)
    settings.shop_opened_at = now_utc
    settings.shop_closed_at = None
    if payload and payload.planned_close_time:
        settings.planned_close_at = parse_planned_close_hhmm(now_utc, payload.planned_close_time)
    else:
        settings.planned_close_at = None
    await db.commit()
    await event_hub.publish("shop_status_changed")
    return _serialize_shop_settings(settings)


@router.post("/admin/shop/close", response_model=ShopSettingsSchema)
async def close_shop(
    _: User = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ShopSettingsSchema:
    settings = await get_or_create_shop_settings(db)
    settings.shop_closed_at = datetime.now(timezone.utc)
    await db.commit()
    await event_hub.publish("shop_status_changed")
    return _serialize_shop_settings(settings)


@router.patch("/admin/shop/close-time", response_model=ShopSettingsSchema)
async def set_shop_close_time(
    payload: ShopCloseTimeRequest,
    _: User = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ShopSettingsSchema:
    settings = await get_or_create_shop_settings(db)
    is_open, opened_at, _ = resolve_shop_window(settings)
    if not is_open or opened_at is None:
        raise HTTPException(status_code=400, detail="Open the shop first before setting a closing time.")
    if payload.planned_close_time:
        planned = parse_planned_close_hhmm(datetime.now(timezone.utc), payload.planned_close_time)
        settings.planned_close_at = planned
    else:
        settings.planned_close_at = None
    await db.commit()
    await event_hub.publish("shop_status_changed")
    return _serialize_shop_settings(settings)


@router.get("/services", response_model=list[ServiceRead])
async def list_services(db: AsyncSession = Depends(get_db)) -> list[Service]:
    return list(
        await db.scalars(select(Service).where(Service.is_active.is_(True)).order_by(Service.name))
    )


@router.get("/staff", response_model=list[StaffRead])
async def list_staff(db: AsyncSession = Depends(get_db)) -> list[StaffProfile]:
    return list(
        await db.scalars(
            select(StaffProfile)
            .options(selectinload(StaffProfile.user), selectinload(StaffProfile.schedules))
            .where(StaffProfile.is_active.is_(True))
            .order_by(StaffProfile.id)
        )
    )


@router.get("/availability", response_model=list[AvailabilitySlot])
async def get_availability(
    staff_id: UUID,
    service_id: UUID | None = None,
    service_ids: str | None = Query(default=None, description="Comma-separated service UUIDs"),
    duration_minutes: int | None = Query(default=None, ge=5, le=480),
    target_date: date = Query(alias="date"),
    db: AsyncSession = Depends(get_db),
) -> list[AvailabilitySlot]:
    parsed_service_ids: list[UUID] | None = None
    if service_ids:
        try:
            parsed_service_ids = [UUID(part.strip()) for part in service_ids.split(",") if part.strip()]
        except ValueError as exc:
            raise HTTPException(status_code=422, detail="Invalid service_ids format") from exc
    slots = await calculate_availability(
        db,
        staff_id=staff_id,
        service_id=service_id,
        service_ids=parsed_service_ids,
        target_date=target_date,
        duration_minutes_override=duration_minutes if not parsed_service_ids else None,
    )
    return [AvailabilitySlot(start_time=slot.start, end_time=slot.end) for slot in slots]


@router.post(
    "/appointments/book",
    response_model=AppointmentRead,
    status_code=201,
    dependencies=[Depends(rate_limit("book_ip", limit=10, window_seconds=60))],
)
async def book_appointment(
    payload: BookingCreate,
    background_tasks: BackgroundTasks,
    current_user: User | None = Depends(get_optional_current_user),
    db: AsyncSession = Depends(get_db),
) -> AppointmentRead:
    await rate_limiter.check(f"book_phone:{payload.phone}", limit=5, window_seconds=600)
    await expire_stale_pending_appointments(db)
    shop_settings = await get_or_create_shop_settings(db)
    is_open, _, effective_close = resolve_shop_window(shop_settings)
    if not is_open or effective_close is None:
        raise HTTPException(
            status_code=400,
            detail="The shop is currently closed for bookings.",
        )

    if shop_settings.require_google_for_booking:
        if (
            current_user is None
            or current_user.role != UserRole.CUSTOMER
            or not current_user.google_sub
        ):
            raise HTTPException(
                status_code=401,
                detail="Please sign in with Google to book an appointment.",
            )

    raw_service_ids = list(payload.service_ids or [])
    if not raw_service_ids and payload.service_id is not None:
        raw_service_ids = [payload.service_id]
    # Deduplicate while preserving order
    unique_service_ids: list[UUID] = []
    seen_ids: set[UUID] = set()
    for sid in raw_service_ids:
        if sid not in seen_ids:
            seen_ids.add(sid)
            unique_service_ids.append(sid)

    selected_services: list[Service] = []
    if unique_service_ids:
        for sid in unique_service_ids:
            selected_services.append(await get_service_or_404(db, sid))
    else:
        selected_services.append(await get_service_or_404(db, None))

    service = selected_services[0]
    total_duration = sum(s.duration_minutes for s in selected_services)
    staff = await get_staff_or_404(db, payload.staff_id)
    today_ist = current_ist_date()
    if staff.checked_in_date != today_ist or staff.checked_out_date == today_ist:
        raise HTTPException(
            status_code=400,
            detail="This barber is not checked in or has checked out for today.",
        )
    start_time = ensure_utc(payload.start_time)
    end_time = start_time + timedelta(minutes=total_duration)
    if end_time > effective_close:
        raise HTTPException(
            status_code=400,
            detail="Selected slot ends after the shop closing time.",
        )

    await assert_booking_slot_available(
        db, staff_id=payload.staff_id, start_time=start_time, end_time=end_time
    )
    if current_user is not None and current_user.role == UserRole.CUSTOMER:
        customer = await db.scalar(
            select(User).where(User.id == current_user.id).with_for_update()
        )
        assert customer is not None
        customer.name = payload.name.strip() or customer.name
        if customer.phone_number.startswith("google-"):
            existing_phone_owner = await db.scalar(
                select(User.id).where(
                    User.phone_number == payload.phone.strip(),
                    User.id != customer.id,
                )
            )
            if existing_phone_owner is None:
                customer.phone_number = payload.phone.strip()
    else:
        customer = await db.scalar(
            select(User).where(User.phone_number == payload.phone).with_for_update()
        )
        if customer is None:
            customer = User(
                name=payload.name.strip(),
                phone_number=payload.phone.strip(),
                role=UserRole.CUSTOMER,
            )
            db.add(customer)
            await db.flush()
        else:
            if customer.role != UserRole.CUSTOMER:
                raise HTTPException(status_code=400, detail="Use a customer phone number to make a booking")
            customer.name = payload.name.strip()

    active_booking = await db.scalar(
        select(Appointment)
        .where(
            Appointment.customer_id == customer.id,
            Appointment.status.in_((AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED)),
        )
        .with_for_update()
        .limit(1)
    )
    if active_booking is not None:
        raise HTTPException(
            status_code=409,
            detail="This phone number already has an active booking. Complete, cancel, or decline it before booking again.",
        )

    raw_cancel_token = secrets.token_urlsafe(32)
    appointment = Appointment(
        customer=customer,
        staff=staff,
        service=service,
        services=selected_services,
        start_time=start_time,
        end_time=end_time,
        status=AppointmentStatus.PENDING,
        cancel_token_hash=_hash_token(raw_cancel_token),
        notes=payload.notes,
    )
    db.add(appointment)
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        # The database exclusion constraint is the authoritative concurrency
        # guard. Two requests can pass the availability query at the same time,
        # but only one of them may commit an overlapping appointment.
        constraint_name = getattr(exc.orig, "constraint_name", None)
        if constraint_name == "uq_appointments_one_active_booking_per_customer" or (
            "uq_appointments_one_active_booking_per_customer" in str(exc.orig)
        ):
            raise HTTPException(
                status_code=409,
                detail="This phone number already has an active booking.",
            ) from exc
        if constraint_name == "no_overlapping_staff_appointments" or (
            "no_overlapping_staff_appointments" in str(exc.orig)
        ):
            raise HTTPException(
                status_code=409,
                detail="Selected time slot is no longer available. Please choose another slot.",
            ) from exc
        raise

    appointment = await _load_appointment(db, appointment.id)
    background_tasks.add_task(notification_service.safe_dispatch_staff_request, appointment)
    background_tasks.add_task(
        notification_service.safe_push_to_staff,
        staff_id=appointment.staff_id,
        title="New Booking Request",
        body=f"{appointment.customer.name} • {_appointment_service_summary(appointment)} at {_format_ist_time(appointment.start_time)}",
        url="/dashboard",
        tag=f"new-booking-{appointment.id}",
    )
    await event_hub.publish(
        "booking_created",
        staff_id=str(appointment.staff_id),
        appointment_id=str(appointment.id),
    )
    result = AppointmentRead.model_validate(appointment)
    result.customer_token = raw_cancel_token
    return result


@router.post("/appointments/actions/{token}/accept", response_model=ActionResponse)
async def accept_appointment(
    token: str,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
) -> ActionResponse:
    appointment = await _apply_token_action(db, token, AppointmentStatus.CONFIRMED)
    # Notify any other customers whose overlapping PENDING requests were auto-declined
    declined_rows = list(
        await db.scalars(
            select(Appointment)
            .options(selectinload(Appointment.customer))
            .where(
                Appointment.staff_id == appointment.staff_id,
                Appointment.id != appointment.id,
                Appointment.status == AppointmentStatus.DECLINED,
                Appointment.start_time < appointment.end_time,
                Appointment.end_time > appointment.start_time,
            )
        )
    )
    for dec in declined_rows:
        background_tasks.add_task(
            notification_service.safe_push_to_customer,
            customer_id=dec.customer_id,
            phone_number=dec.customer.phone_number,
            title="Slot Taken — Booking Declined",
            body=f"Another booking was confirmed for {_format_ist_time(dec.start_time)}. Please choose a different time slot.",
            url="/",
            tag=f"cust-dec-{dec.id}",
        )
    background_tasks.add_task(notification_service.safe_dispatch_customer_update, appointment)
    background_tasks.add_task(
        notification_service.safe_push_to_customer,
        customer_id=appointment.customer_id,
        phone_number=appointment.customer.phone_number,
        title="Booking Confirmed!",
        body=f"Your {_appointment_service_summary(appointment)} at {_format_ist_time(appointment.start_time)} is confirmed.",
        url="/my-bookings",
        tag=f"cust-conf-{appointment.id}",
    )
    await event_hub.publish(
        "booking_updated",
        staff_id=str(appointment.staff_id),
        appointment_id=str(appointment.id),
    )
    return ActionResponse(
        appointment_id=appointment.id,
        status=appointment.status,
        message="Appointment confirmed",
    )


@router.post("/appointments/actions/{token}/decline", response_model=ActionResponse)
async def decline_appointment(
    token: str,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
) -> ActionResponse:
    appointment = await _apply_token_action(db, token, AppointmentStatus.DECLINED)
    background_tasks.add_task(notification_service.safe_dispatch_customer_update, appointment)
    background_tasks.add_task(
        notification_service.safe_push_to_customer,
        customer_id=appointment.customer_id,
        phone_number=appointment.customer.phone_number,
        title="Booking Declined",
        body="The barber could not accept this slot. Please pick another time.",
        url="/",
        tag=f"cust-dec-{appointment.id}",
    )
    await event_hub.publish(
        "booking_updated",
        staff_id=str(appointment.staff_id),
        appointment_id=str(appointment.id),
    )
    return ActionResponse(
        appointment_id=appointment.id,
        status=appointment.status,
        message="Appointment declined",
    )


@router.get("/admin/dashboard/daily-schedule", response_model=DailyScheduleResponse)
async def daily_schedule(
    target_date: date = Query(alias="date"),
    staff_id: UUID | None = Query(None, alias="staff_id"),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.STAFF)),
    db: AsyncSession = Depends(get_db),
) -> DailyScheduleResponse:
    if await expire_stale_pending_appointments(db) > 0:
        await db.commit()

    day_start = datetime.combine(target_date, time.min, tzinfo=IST).astimezone(timezone.utc)
    day_end = day_start + timedelta(days=1)
    
    query = (
        select(Appointment)
        .options(
            selectinload(Appointment.customer),
            selectinload(Appointment.service),
            selectinload(Appointment.services),
            selectinload(Appointment.staff).selectinload(StaffProfile.user),
        )
        .where(Appointment.start_time >= day_start)
        .where(Appointment.start_time < day_end)
    )

    # Strict role isolation: Staff can only see their own appointments
    if current_user.role == UserRole.STAFF:
        staff_profile = await db.scalar(
            select(StaffProfile).where(StaffProfile.user_id == current_user.id)
        )
        if staff_profile is None:
            raise HTTPException(status_code=403, detail="Staff profile not found for this user")
        query = query.where(Appointment.staff_id == staff_profile.id)
    elif current_user.role == UserRole.ADMIN and staff_id is not None:
        # Shop Owner can optionally filter by a specific staff member
        query = query.where(Appointment.staff_id == staff_id)

    appointments = list(await db.scalars(query.order_by(Appointment.start_time)))
    return DailyScheduleResponse(date=target_date, appointments=appointments)


@router.get("/admin/dashboard/staff-timelines", response_model=StaffTimelinesResponse)
async def staff_timelines(
    target_date: date = Query(alias="date"),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.STAFF)),
    db: AsyncSession = Depends(get_db),
) -> StaffTimelinesResponse:
    now_utc = datetime.now(timezone.utc)
    shop_settings = await get_or_create_shop_settings(db)
    day_start = datetime.combine(target_date, time.min, tzinfo=IST).astimezone(timezone.utc)
    day_end = day_start + timedelta(days=1)

    staff_query = select(StaffProfile).where(StaffProfile.is_active.is_(True)).order_by(StaffProfile.id)
    if current_user.role == UserRole.STAFF:
        staff_query = staff_query.where(StaffProfile.user_id == current_user.id)
    staff_rows = list(await db.scalars(staff_query))
    staff_ids = [s.id for s in staff_rows]

    appts_by_staff: dict[UUID, list[Appointment]] = {sid: [] for sid in staff_ids}
    if staff_ids:
        appts = list(
            await db.scalars(
                select(Appointment)
                .where(
                    Appointment.staff_id.in_(staff_ids),
                    Appointment.start_time >= day_start,
                    Appointment.start_time < day_end,
                    Appointment.status.in_(
                        (
                            AppointmentStatus.PENDING,
                            AppointmentStatus.CONFIRMED,
                            AppointmentStatus.COMPLETED,
                        )
                    ),
                )
                .order_by(Appointment.start_time)
            )
        )
        for appt in appts:
            appts_by_staff[appt.staff_id].append(appt)

    timelines: list[StaffTimelineRead] = []
    for staff in staff_rows:
        built = build_staff_timeline_slots(
            target_date=target_date,
            shop_settings=shop_settings,
            appointments=appts_by_staff.get(staff.id, []),
            now_utc=now_utc,
        )
        timelines.append(
            StaffTimelineRead(
                staff_id=staff.id,
                slots=[
                    TimelineSlotRead(
                        start_time=start_t,
                        end_time=end_t,
                        status=status_str,
                        appointment_id=appt_id,
                    )
                    for start_t, end_t, status_str, appt_id in built
                ],
            )
        )
    return StaffTimelinesResponse(date=target_date, server_time=now_utc, timelines=timelines)


@router.patch("/admin/appointments/{appointment_id}/status", response_model=AppointmentRead)
async def update_appointment_status(
    appointment_id: UUID,
    payload: AppointmentStatusUpdate,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.STAFF)),
    db: AsyncSession = Depends(get_db),
) -> Appointment:
    allowed = {
        AppointmentStatus.CONFIRMED,
        AppointmentStatus.DECLINED,
        AppointmentStatus.COMPLETED,
        AppointmentStatus.CANCELLED,
    }
    if payload.status not in allowed:
        raise HTTPException(status_code=400, detail="Unsupported appointment status transition")
    if await expire_stale_pending_appointments(db) > 0:
        await db.commit()

    appointment = await db.scalar(
        select(Appointment).where(Appointment.id == appointment_id).with_for_update()
    )
    if appointment is None:
        raise HTTPException(status_code=404, detail="Appointment not found")
    if appointment.status == AppointmentStatus.CANCELLED and payload.status == AppointmentStatus.CONFIRMED:
        raise HTTPException(
            status_code=400,
            detail="Booking request was auto-cancelled (not accepted within 10 minutes).",
        )

    # Staff can only update their own appointments
    if current_user.role == UserRole.STAFF:
        staff_profile = await db.scalar(
            select(StaffProfile).where(StaffProfile.user_id == current_user.id)
        )
        if staff_profile is None or appointment.staff_id != staff_profile.id:
            raise HTTPException(status_code=403, detail="Staff can only modify their own assigned appointments")

    appointment.status = payload.status
    appointment.action_token = None
    if payload.status == AppointmentStatus.COMPLETED:
        now_utc = datetime.now(timezone.utc)
        start_utc = ensure_utc(appointment.start_time)
        end_utc = ensure_utc(appointment.end_time)
        if now_utc < end_utc:
            # Free up remaining unused chair time while keeping a valid non-empty range
            appointment.end_time = max(now_utc, start_utc + timedelta(minutes=1))
    declined_targets: list[tuple[UUID, UUID, str, datetime]] = []
    if payload.status == AppointmentStatus.CONFIRMED:
        # Queue mode: first accepted booking wins; auto-decline all overlapping PENDING requests.
        overlapping = list(
            await db.scalars(
                select(Appointment)
                .options(selectinload(Appointment.customer))
                .where(
                    Appointment.staff_id == appointment.staff_id,
                    Appointment.id != appointment.id,
                    Appointment.status == AppointmentStatus.PENDING,
                    Appointment.start_time < appointment.end_time,
                    Appointment.end_time > appointment.start_time,
                )
            )
        )
        declined_targets = [
            (o.id, o.customer_id, o.customer.phone_number, o.start_time)
            for o in overlapping
        ]
        if overlapping:
            await db.execute(
                update(Appointment)
                .where(Appointment.id.in_([o.id for o in overlapping]))
                .values(status=AppointmentStatus.DECLINED, action_token=None)
            )
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(
            status_code=409,
            detail="This time slot was already confirmed for another customer.",
        ) from exc
    await event_hub.publish(
        "booking_updated",
        staff_id=str(appointment.staff_id),
        appointment_id=str(appointment.id),
    )
    loaded = await _load_appointment(db, appointment_id)
    if loaded.status in {AppointmentStatus.CONFIRMED, AppointmentStatus.DECLINED, AppointmentStatus.CANCELLED}:
        if loaded.status == AppointmentStatus.CONFIRMED:
            push_title = "Booking Confirmed!"
            push_body = f"Your {_appointment_service_summary(loaded)} at {_format_ist_time(loaded.start_time)} is confirmed."
        elif loaded.status == AppointmentStatus.DECLINED:
            push_title = "Booking Declined"
            push_body = "The barber could not accept this slot. Please pick another time."
        else:
            push_title = "Booking Cancelled"
            push_body = f"Your booking for {_format_ist_time(loaded.start_time)} was cancelled."
        background_tasks.add_task(
            notification_service.safe_push_to_customer,
            customer_id=loaded.customer_id,
            phone_number=loaded.customer.phone_number,
            title=push_title,
            body=push_body,
            url="/my-bookings",
            tag=f"cust-status-{loaded.id}",
        )
    for dec_id, dec_cust_id, dec_phone, dec_start in declined_targets:
        background_tasks.add_task(
            notification_service.safe_push_to_customer,
            customer_id=dec_cust_id,
            phone_number=dec_phone,
            title="Slot Taken — Booking Declined",
            body=f"Another booking was confirmed for {_format_ist_time(dec_start)}. Please choose a different time slot.",
            url="/",
            tag=f"cust-dec-{dec_id}",
        )
    return loaded


@router.post("/admin/appointments/manual-busy", response_model=AppointmentRead, status_code=201)
async def set_manual_busy(
    payload: ManualBusyCreate,
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.STAFF)),
    db: AsyncSession = Depends(get_db),
) -> Appointment:
    if current_user.role == UserRole.STAFF:
        staff = await db.scalar(
            select(StaffProfile).where(StaffProfile.user_id == current_user.id, StaffProfile.is_active.is_(True))
        )
        if staff is None:
            raise HTTPException(status_code=403, detail="Staff profile not found")
        today_ist = current_ist_date()
        if staff.checked_in_date != today_ist or staff.checked_out_date == today_ist:
            raise HTTPException(status_code=400, detail="Check in first before setting a walk-in session.")
    else:
        if payload.staff_id is None:
            raise HTTPException(status_code=400, detail="staff_id is required for admin")
        staff = await get_staff_or_404(db, payload.staff_id)

    shop_settings = await get_or_create_shop_settings(db)
    is_open, _, _ = resolve_shop_window(shop_settings)
    if not is_open:
        raise HTTPException(status_code=400, detail="Shop is currently closed.")

    now = datetime.now(timezone.utc)
    end_time = now + timedelta(minutes=payload.duration_minutes)
    await assert_booking_slot_available(db, staff_id=staff.id, start_time=now, end_time=end_time)

    walk_in_service = await get_or_create_special_service(
        db,
        WALK_IN_SERVICE_ID,
        "Walk-in Service",
        "Walk-in customer being served at the shop. Duration and price determined in-person.",
    )
    walk_in_customer = User(
        name=payload.customer_name.strip() if payload.customer_name and payload.customer_name.strip() else "Walk-in Customer",
        phone_number=f"walkin-{uuid4().hex[:12]}",
        role=UserRole.CUSTOMER,
    )
    db.add(walk_in_customer)
    await db.flush()

    appointment = Appointment(
        customer=walk_in_customer,
        staff=staff,
        service=walk_in_service,
        start_time=now,
        end_time=end_time,
        status=AppointmentStatus.CONFIRMED,
        notes=(
            payload.notes.strip()
            if payload.notes and payload.notes.strip()
            else f"Walk-in: {payload.duration_minutes} min session"
        ),
    )
    db.add(appointment)
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Another booking overlaps this walk-in window. Please choose a shorter duration.",
        ) from exc
    await event_hub.publish(
        "booking_created",
        staff_id=str(appointment.staff_id),
        appointment_id=str(appointment.id),
    )
    return await _load_appointment(db, appointment.id)


@router.post(
    "/appointments/device-lookup",
    response_model=list[AppointmentRead],
    dependencies=[Depends(rate_limit("device_lookup", limit=30, window_seconds=60))],
)
async def device_bookings_lookup(
    payload: DeviceBookingsLookup,
    db: AsyncSession = Depends(get_db),
) -> list[Appointment]:
    if await expire_stale_pending_appointments(db) > 0:
        await db.commit()
    if not payload.appointment_ids:
        return []
    customer = await db.scalar(select(User).where(User.phone_number == payload.phone_number))
    if customer is None:
        return []
    return list(
        await db.scalars(
            select(Appointment)
            .options(
                selectinload(Appointment.customer),
                selectinload(Appointment.service),
                selectinload(Appointment.staff).selectinload(StaffProfile.user),
            )
            .where(
                Appointment.id.in_(payload.appointment_ids),
                Appointment.customer_id == customer.id,
            )
            .order_by(Appointment.start_time.desc())
        )
    )


@router.post(
    "/appointments/{appointment_id}/cancel",
    response_model=AppointmentRead,
    dependencies=[Depends(rate_limit("cancel_appt", limit=10, window_seconds=60))],
)
async def cancel_customer_appointment(
    appointment_id: UUID,
    payload: CustomerCancelRequest,
    background_tasks: BackgroundTasks,
    current_user: User | None = Depends(get_optional_current_user),
    db: AsyncSession = Depends(get_db),
) -> Appointment:
    appointment = await db.scalar(
        select(Appointment)
        .options(selectinload(Appointment.customer))
        .where(Appointment.id == appointment_id)
        .with_for_update()
    )
    if appointment is None:
        raise HTTPException(status_code=404, detail="Appointment not found")
    is_owner = current_user is not None and appointment.customer_id == current_user.id
    if not is_owner:
        if not payload.phone_number or appointment.customer.phone_number != payload.phone_number:
            raise HTTPException(status_code=403, detail="Phone number does not match this appointment")
        if appointment.cancel_token_hash:
            provided = payload.customer_token or ""
            if not provided or not hmac.compare_digest(
                _hash_token(provided), appointment.cancel_token_hash
            ):
                raise HTTPException(
                    status_code=403,
                    detail="Missing or invalid booking cancellation token.",
                )
    if appointment.status not in {AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED}:
        raise HTTPException(status_code=400, detail="Only pending or confirmed appointments can be cancelled")

    appointment.status = AppointmentStatus.CANCELLED
    appointment.action_token = None
    await db.commit()
    await event_hub.publish(
        "booking_updated",
        staff_id=str(appointment.staff_id),
        appointment_id=str(appointment.id),
    )
    loaded = await _load_appointment(db, appointment_id)
    background_tasks.add_task(
        notification_service.safe_push_to_staff,
        staff_id=loaded.staff_id,
        title="Booking Cancelled",
        body=f"{loaded.customer.name} cancelled their {_format_ist_time(loaded.start_time)} booking.",
        url="/dashboard",
        tag=f"cancel-booking-{loaded.id}",
    )
    return loaded


@router.post("/admin/services", response_model=ServiceRead, status_code=201)
async def upsert_service(
    payload: ServiceCreate,
    _: User = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> Service:
    service = Service(**payload.model_dump())
    db.add(service)
    await db.commit()
    await db.refresh(service)
    return service


@router.patch("/admin/services/{service_id}", response_model=ServiceRead)
async def update_service(
    service_id: UUID,
    payload: ServiceUpdate,
    _: User = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> Service:
    service = await db.scalar(select(Service).where(Service.id == service_id))
    if service is None:
        raise HTTPException(status_code=404, detail="Service not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(service, field, value)
    await db.commit()
    await db.refresh(service)
    return service


@router.delete("/admin/services/{service_id}", status_code=204)
async def delete_service(
    service_id: UUID,
    _: User = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> None:
    service = await db.scalar(select(Service).where(Service.id == service_id))
    if service is None:
        raise HTTPException(status_code=404, detail="Service not found")
    service.is_active = False
    await db.commit()


@router.post("/admin/staff/schedule", response_model=StaffScheduleRead, status_code=201)
async def configure_staff_schedule(
    payload: StaffScheduleCreate,
    _: User = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> StaffSchedule:
    await get_staff_or_404(db, payload.staff_id)
    if payload.start_time >= payload.end_time:
        raise HTTPException(status_code=400, detail="start_time must be before end_time")
    schedule = StaffSchedule(**payload.model_dump())
    db.add(schedule)
    await db.commit()
    await db.refresh(schedule)
    return schedule


@router.post("/admin/staff", response_model=StaffRead, status_code=201)
async def create_staff_member(
    payload: StaffCreate,
    _: User = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> StaffProfile:
    existing_user = await db.scalar(
        select(User)
        .options(selectinload(User.staff_profile))
        .where(User.phone_number == payload.phone_number)
    )
    if existing_user is None and payload.email:
        existing_user = await db.scalar(
            select(User)
            .options(selectinload(User.staff_profile))
            .where(func.lower(User.email) == payload.email.lower())
        )
    invite_code: str | None = None
    if existing_user is not None:
        if existing_user.role == UserRole.CUSTOMER:
            raise HTTPException(status_code=409, detail="This phone number is already registered as a customer.")
        if existing_user.staff_profile and existing_user.staff_profile.is_active:
            detail = (
                "You are already registered as a barber."
                if existing_user.role == UserRole.ADMIN
                else "An active barber with this phone number already exists."
            )
            raise HTTPException(status_code=409, detail=detail)

        existing_user.name = payload.name.strip() or existing_user.name
        if payload.email:
            existing_user.email = payload.email

        # Keep the shop owner's ADMIN login, PIN, and active sessions intact.
        if existing_user.role != UserRole.ADMIN:
            existing_user.pin_hash = None
            existing_user.pin_failed_attempts = 0
            existing_user.pin_locked_until = None
            existing_user.token_version += 1
            invite_code, _ = _issue_invite_code(existing_user)

        profile = existing_user.staff_profile
        if profile is None:
            profile = StaffProfile(
                user=existing_user,
                bio=payload.bio.strip() if payload.bio and payload.bio.strip() else None,
                photo_url=payload.photo_url,
                is_active=True,
                specialties=[],
            )
            db.add(profile)
            await db.flush()
            for weekday in range(6):
                db.add(
                    StaffSchedule(
                        staff_id=profile.id,
                        day_of_week=weekday,
                        start_time=time(9, 0),
                        end_time=time(19, 0),
                    )
                )
                db.add(
                    StaffSchedule(
                        staff_id=profile.id,
                        day_of_week=weekday,
                        start_time=time(13, 0),
                        end_time=time(13, 30),
                        is_off=True,
                    )
                )
        else:
            profile.bio = payload.bio.strip() if payload.bio and payload.bio.strip() else None
            profile.photo_url = payload.photo_url
            profile.is_active = True
        await db.commit()
        await event_hub.publish("staff_updated", staff_id=str(profile.id))
    else:
        user = User(
            name=payload.name.strip(),
            phone_number=payload.phone_number,
            email=payload.email,
            role=UserRole.STAFF,
            pin_hash=None,
        )
        invite_code, _ = _issue_invite_code(user)
        profile = StaffProfile(
            user=user,
            bio=payload.bio.strip() if payload.bio and payload.bio.strip() else None,
            photo_url=payload.photo_url,
            is_active=True,
            specialties=[],
        )
        db.add(profile)
        await db.flush()

        for weekday in range(6):
            db.add(
                StaffSchedule(
                    staff_id=profile.id,
                    day_of_week=weekday,
                    start_time=time(9, 0),
                    end_time=time(19, 0),
                )
            )
            db.add(
                StaffSchedule(
                    staff_id=profile.id,
                    day_of_week=weekday,
                    start_time=time(13, 0),
                    end_time=time(13, 30),
                    is_off=True,
                )
            )
        await db.commit()

    loaded = await db.scalar(
        select(StaffProfile)
        .options(selectinload(StaffProfile.user), selectinload(StaffProfile.schedules))
        .where(StaffProfile.id == profile.id)
    )
    assert loaded is not None
    result = StaffRead.model_validate(loaded)
    result.invite_code = invite_code
    return result


@router.post("/admin/staff/{staff_id}/reset-pin", response_model=StaffInviteResponse)
async def reset_staff_pin(
    staff_id: UUID,
    _: User = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> StaffInviteResponse:
    profile = await db.scalar(
        select(StaffProfile)
        .options(selectinload(StaffProfile.user))
        .where(StaffProfile.id == staff_id, StaffProfile.is_active.is_(True))
    )
    if profile is None:
        raise HTTPException(status_code=404, detail="Barber not found")
    profile.user.pin_hash = None
    profile.user.pin_failed_attempts = 0
    profile.user.pin_locked_until = None
    profile.user.token_version += 1
    invite_code, expires_at = _issue_invite_code(profile.user)
    await db.commit()
    return StaffInviteResponse(staff_id=profile.id, invite_code=invite_code, expires_at=expires_at)


@router.patch("/admin/staff/{staff_id}", response_model=StaffRead)
async def update_staff_member(
    staff_id: UUID,
    payload: StaffUpdate,
    _: User = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> StaffProfile:
    profile = await db.scalar(
        select(StaffProfile)
        .options(selectinload(StaffProfile.user), selectinload(StaffProfile.schedules))
        .where(StaffProfile.id == staff_id, StaffProfile.is_active.is_(True))
    )
    if profile is None:
        raise HTTPException(status_code=404, detail="Barber not found")

    if payload.name is not None:
        profile.user.name = payload.name.strip()
    if payload.phone_number is not None and payload.phone_number != profile.user.phone_number:
        conflict = await db.scalar(
            select(User.id).where(
                User.phone_number == payload.phone_number,
                User.id != profile.user.id,
            )
        )
        if conflict is not None:
            raise HTTPException(status_code=409, detail="Another account already uses this phone number.")
        profile.user.phone_number = payload.phone_number
    if "email" in payload.model_fields_set:
        new_email = payload.email
        if new_email != profile.user.email:
            if new_email is not None:
                conflict = await db.scalar(
                    select(User.id).where(
                        User.email == new_email,
                        User.id != profile.user.id,
                    )
                )
                if conflict is not None:
                    raise HTTPException(status_code=409, detail="Another account already uses this Google email.")
            profile.user.email = new_email
            # Clear old Google link so only the newly linked email can sign in
            profile.user.google_sub = None
    if payload.bio is not None:
        profile.bio = payload.bio.strip() or None
    if "photo_url" in payload.model_fields_set:
        profile.photo_url = payload.photo_url

    profile_id = profile.id
    await db.commit()
    await event_hub.publish("staff_updated", staff_id=str(profile_id))
    reloaded = await db.scalar(
        select(StaffProfile)
        .options(selectinload(StaffProfile.user), selectinload(StaffProfile.schedules))
        .where(StaffProfile.id == profile_id)
    )
    return reloaded if reloaded is not None else profile


@router.delete("/admin/staff/{staff_id}", status_code=204)
async def remove_staff_member(
    staff_id: UUID,
    force: bool = Query(default=False, description="Cancel active bookings before deactivating barber"),
    _: User = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> None:
    profile = await db.scalar(
        select(StaffProfile)
        .options(selectinload(StaffProfile.user))
        .where(StaffProfile.id == staff_id, StaffProfile.is_active.is_(True))
    )
    if profile is None:
        raise HTTPException(status_code=404, detail="Barber not found")

    active_count = int(
        (
            await db.scalar(
                select(func.count(Appointment.id)).where(
                    Appointment.staff_id == staff_id,
                    Appointment.status.in_(
                        (AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED)
                    ),
                )
            )
        )
        or 0
    )
    if active_count > 0 and not force:
        raise HTTPException(
            status_code=409,
            detail=(
                f"This barber still has {active_count} active booking(s). "
                "Complete or cancel them first, or remove with force=true to cancel them automatically."
            ),
        )
    if active_count > 0 and force:
        await db.execute(
            update(Appointment)
            .where(
                Appointment.staff_id == staff_id,
                Appointment.status.in_(
                    (AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED)
                ),
            )
            .values(status=AppointmentStatus.CANCELLED, action_token=None)
        )

    profile.is_active = False
    if profile.user.role != UserRole.ADMIN:
        profile.user.pin_hash = None
        profile.user.token_version += 1
    await db.commit()
    await event_hub.publish("staff_updated", staff_id=str(profile.id))


@router.post("/admin/staff/check-in", response_model=StaffRead)
async def staff_check_in(
    staff_id: UUID | None = Query(None),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.STAFF)),
    db: AsyncSession = Depends(get_db),
) -> StaffProfile:
    if current_user.role == UserRole.STAFF:
        profile = await db.scalar(
            select(StaffProfile)
            .options(selectinload(StaffProfile.user), selectinload(StaffProfile.schedules))
            .where(StaffProfile.user_id == current_user.id, StaffProfile.is_active.is_(True))
        )
    else:
        if staff_id is None:
            raise HTTPException(status_code=400, detail="staff_id is required for admin")
        profile = await db.scalar(
            select(StaffProfile)
            .options(selectinload(StaffProfile.user), selectinload(StaffProfile.schedules))
            .where(StaffProfile.id == staff_id, StaffProfile.is_active.is_(True))
        )
    if profile is None:
        raise HTTPException(status_code=404, detail="Barber not found")

    shop_settings = await get_or_create_shop_settings(db)
    is_open, _, _ = resolve_shop_window(shop_settings)
    if not is_open:
        raise HTTPException(
            status_code=400,
            detail="Shop is currently closed. Ask the owner to open the shop first.",
        )

    profile.checked_in_date = current_ist_date()
    profile.checked_out_date = None
    profile_id = profile.id
    await db.commit()
    await event_hub.publish("staff_updated", staff_id=str(profile_id))
    reloaded = await db.scalar(
        select(StaffProfile)
        .options(selectinload(StaffProfile.user), selectinload(StaffProfile.schedules))
        .where(StaffProfile.id == profile_id)
    )
    return reloaded if reloaded is not None else profile


@router.post("/admin/staff/check-out", response_model=StaffRead)
async def staff_check_out(
    staff_id: UUID | None = Query(None),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.STAFF)),
    db: AsyncSession = Depends(get_db),
) -> StaffProfile:
    if current_user.role == UserRole.STAFF:
        profile = await db.scalar(
            select(StaffProfile)
            .options(selectinload(StaffProfile.user), selectinload(StaffProfile.schedules))
            .where(StaffProfile.user_id == current_user.id, StaffProfile.is_active.is_(True))
        )
    else:
        if staff_id is None:
            raise HTTPException(status_code=400, detail="staff_id is required for admin")
        profile = await db.scalar(
            select(StaffProfile)
            .options(selectinload(StaffProfile.user), selectinload(StaffProfile.schedules))
            .where(StaffProfile.id == staff_id, StaffProfile.is_active.is_(True))
        )
    if profile is None:
        raise HTTPException(status_code=404, detail="Barber not found")

    profile.checked_out_date = current_ist_date()
    profile_id = profile.id
    await db.commit()
    await event_hub.publish("staff_updated", staff_id=str(profile_id))
    reloaded = await db.scalar(
        select(StaffProfile)
        .options(selectinload(StaffProfile.user), selectinload(StaffProfile.schedules))
        .where(StaffProfile.id == profile_id)
    )
    return reloaded if reloaded is not None else profile


@router.get("/customer/my-appointments", response_model=list[AppointmentRead])
async def my_appointments(
    current_user: User = Depends(require_roles(UserRole.CUSTOMER, UserRole.ADMIN, UserRole.STAFF)),
    db: AsyncSession = Depends(get_db),
) -> list[Appointment]:
    if await expire_stale_pending_appointments(db) > 0:
        await db.commit()
    return list(
        await db.scalars(
            select(Appointment)
            .options(
                selectinload(Appointment.customer),
                selectinload(Appointment.service),
                selectinload(Appointment.staff).selectinload(StaffProfile.user),
            )
            .where(Appointment.customer_id == current_user.id)
            .order_by(Appointment.start_time.desc())
        )
    )


@router.get(
    "/auth/pin/status",
    response_model=PINStatusResponse,
    dependencies=[Depends(rate_limit("pin_status", limit=20, window_seconds=60))],
)
async def pin_status(
    phone_number: str = Query(min_length=10, max_length=32),
    db: AsyncSession = Depends(get_db),
) -> PINStatusResponse:
    try:
        normalized_phone = normalize_indian_mobile_number(phone_number)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    user = await db.scalar(
        select(User).options(selectinload(User.staff_profile)).where(User.phone_number == normalized_phone)
    )
    if user is None or user.role not in {UserRole.ADMIN, UserRole.STAFF}:
        return PINStatusResponse(exists=False, has_pin=False)
    if user.role == UserRole.STAFF and (user.staff_profile is None or not user.staff_profile.is_active):
        return PINStatusResponse(exists=False, has_pin=False)
    return PINStatusResponse(
        exists=True,
        has_pin=user.pin_hash is not None,
        requires_invite=user.pin_hash is None and user.pin_invite_token_hash is not None,
        name=user.name,
        role=user.role,
    )


@router.post(
    "/auth/pin/setup",
    response_model=TokenResponse,
    dependencies=[Depends(rate_limit("pin_setup", limit=10, window_seconds=60))],
)
async def pin_setup(payload: PINSetup, db: AsyncSession = Depends(get_db)) -> TokenResponse:
    now = datetime.now(timezone.utc)
    user = await db.scalar(
        select(User).options(selectinload(User.staff_profile)).where(User.phone_number == payload.phone_number.strip()).with_for_update()
    )
    if user is None or user.role not in {UserRole.ADMIN, UserRole.STAFF}:
        raise HTTPException(status_code=404, detail="No staff or owner account found for this phone number")
    if user.role == UserRole.STAFF and (user.staff_profile is None or not user.staff_profile.is_active):
        raise HTTPException(status_code=403, detail="This barber account has been deactivated")
    if user.pin_hash is not None:
        raise HTTPException(status_code=409, detail="PIN is already set up. Please sign in with your PIN.")
    if user.pin_invite_token_hash is not None:
        if (
            user.pin_invite_expires_at is None
            or ensure_utc(user.pin_invite_expires_at) < now
        ):
            raise HTTPException(
                status_code=403,
                detail="Invite code has expired. Ask the shop owner to reset your PIN for a new code.",
            )
        provided_code = (payload.invite_code or "").strip()
        if not provided_code or not hmac.compare_digest(
            _hash_token(provided_code), user.pin_invite_token_hash
        ):
            raise HTTPException(
                status_code=403,
                detail="Valid 6-digit owner invite code is required to set up your PIN.",
            )

    user.pin_hash = hash_pin(payload.pin)
    user.pin_invite_token_hash = None
    user.pin_invite_expires_at = None
    user.pin_failed_attempts = 0
    user.pin_locked_until = None
    user.token_version += 1
    await db.commit()
    return TokenResponse(
        access_token=create_access_token(user.id, user.role, user.token_version),
        user=user,
    )


@router.post(
    "/auth/pin/login",
    response_model=TokenResponse,
    dependencies=[Depends(rate_limit("pin_login", limit=10, window_seconds=60))],
)
async def pin_login(payload: PINLogin, db: AsyncSession = Depends(get_db)) -> TokenResponse:
    now = datetime.now(timezone.utc)
    user = await db.scalar(
        select(User).options(selectinload(User.staff_profile)).where(User.phone_number == payload.phone_number.strip()).with_for_update()
    )
    if user is None or user.role not in {UserRole.ADMIN, UserRole.STAFF} or user.pin_hash is None:
        raise HTTPException(status_code=401, detail="Invalid phone number or PIN")
    if user.role == UserRole.STAFF and (user.staff_profile is None or not user.staff_profile.is_active):
        raise HTTPException(status_code=403, detail="This barber account has been deactivated")
    if user.pin_locked_until is not None and user.pin_locked_until > now:
        raise HTTPException(status_code=429, detail="Too many failed PIN attempts. Please try again later.")
    if not verify_pin(payload.pin, user.pin_hash):
        user.pin_failed_attempts += 1
        if user.pin_failed_attempts >= 5:
            user.pin_locked_until = now + timedelta(minutes=15)
            user.pin_failed_attempts = 0
        await db.commit()
        raise HTTPException(status_code=401, detail="Invalid phone number or PIN")

    user.pin_failed_attempts = 0
    user.pin_locked_until = None
    await db.commit()
    return TokenResponse(
        access_token=create_access_token(user.id, user.role, user.token_version),
        user=user,
    )


@router.post(
    "/auth/google",
    response_model=TokenResponse,
    dependencies=[Depends(rate_limit("google_login", limit=20, window_seconds=60))],
)
async def google_login(
    payload: GoogleLoginRequest,
    db: AsyncSession = Depends(get_db),
) -> TokenResponse:
    claims = await verify_google_id_token(payload.credential)
    google_sub = str(claims["sub"])
    email = str(claims["email"]).strip().lower()
    display_name = str(claims.get("name") or email.split("@")[0]).strip()[:160]
    settings = get_settings()

    user = await db.scalar(
        select(User)
        .options(selectinload(User.staff_profile))
        .where(User.google_sub == google_sub)
    )
    if user is None:
        user = await db.scalar(
            select(User)
            .options(selectinload(User.staff_profile))
            .where(User.email == email)
        )
    if (
        user is None
        and settings.admin_google_email
        and email == settings.admin_google_email.strip().lower()
    ):
        user = await db.scalar(
            select(User)
            .options(selectinload(User.staff_profile))
            .where(User.role == UserRole.ADMIN)
            .limit(1)
        )

    if user is not None:
        if user.role == UserRole.STAFF and (
            user.staff_profile is None or not user.staff_profile.is_active
        ):
            raise HTTPException(
                status_code=403, detail="This barber account has been deactivated"
            )
        user.google_sub = google_sub
        if not user.email:
            user.email = email
        if not user.name:
            user.name = display_name
        await db.commit()
    else:
        user = User(
            name=display_name,
            phone_number=f"google-{uuid4().hex[:16]}",
            email=email,
            google_sub=google_sub,
            role=UserRole.CUSTOMER,
        )
        db.add(user)
        await db.commit()
        await db.refresh(user)

    return TokenResponse(
        access_token=create_access_token(user.id, user.role, user.token_version),
        user=user,
    )


@router.post("/auth/logout", status_code=204)
async def logout(
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.STAFF, UserRole.CUSTOMER)),
    db: AsyncSession = Depends(get_db),
) -> None:
    current_user.token_version += 1
    await db.commit()


async def _apply_token_action(
    db: AsyncSession, token: str, new_status: AppointmentStatus
) -> Appointment:
    if await expire_stale_pending_appointments(db) > 0:
        await db.commit()
    appointment = await db.scalar(
        select(Appointment)
        .options(
            selectinload(Appointment.customer),
            selectinload(Appointment.service),
            selectinload(Appointment.services),
            selectinload(Appointment.staff).selectinload(StaffProfile.user),
        )
        .where(
            Appointment.action_token == token,
            Appointment.status == AppointmentStatus.PENDING,
        )
        .with_for_update()
    )
    if appointment is None:
        raise HTTPException(status_code=404, detail="Action link is invalid or already used")
    appointment.status = new_status
    appointment.action_token = None
    if new_status == AppointmentStatus.CONFIRMED:
        await db.execute(
            update(Appointment)
            .where(
                Appointment.staff_id == appointment.staff_id,
                Appointment.id != appointment.id,
                Appointment.status == AppointmentStatus.PENDING,
                Appointment.start_time < appointment.end_time,
                Appointment.end_time > appointment.start_time,
            )
            .values(status=AppointmentStatus.DECLINED, action_token=None)
        )
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(
            status_code=409,
            detail="This time slot was already confirmed for another customer.",
        ) from exc
    return await _load_appointment(db, appointment.id)


async def _load_appointment(db: AsyncSession, appointment_id: UUID) -> Appointment:
    appointment = await db.scalar(
        select(Appointment)
        .options(
            selectinload(Appointment.customer),
            selectinload(Appointment.service),
            selectinload(Appointment.services),
            selectinload(Appointment.staff).selectinload(StaffProfile.user),
        )
        .where(Appointment.id == appointment_id)
    )
    if appointment is None:
        raise HTTPException(status_code=404, detail="Appointment not found")
    return appointment


@router.get("/push/vapid-public-key", response_model=VapidPublicKeyResponse)
async def get_vapid_public_key() -> VapidPublicKeyResponse:
    settings = get_settings()
    enabled = bool(settings.vapid_public_key and settings.vapid_private_key)
    return VapidPublicKeyResponse(
        enabled=enabled,
        public_key=settings.vapid_public_key.strip() if enabled and settings.vapid_public_key else None,
    )


@router.post(
    "/push/subscribe",
    dependencies=[Depends(rate_limit("push_sub", limit=30, window_seconds=60))],
)
async def subscribe_push(
    payload: PushSubscribeRequest,
    current_user: User | None = Depends(get_optional_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    staff_id: UUID | None = None
    role = "CUSTOMER"
    phone_number = payload.phone_number
    user_id: UUID | None = None

    if current_user is not None:
        user_id = current_user.id
        role = current_user.role.value
        phone_number = phone_number or current_user.phone_number
        if current_user.role in {UserRole.STAFF, UserRole.ADMIN}:
            staff_profile = await db.scalar(
                select(StaffProfile).where(
                    StaffProfile.user_id == current_user.id,
                    StaffProfile.is_active.is_(True),
                )
            )
            if staff_profile is not None:
                staff_id = staff_profile.id

    existing = await db.scalar(
        select(PushSubscription).where(PushSubscription.endpoint == payload.endpoint)
    )
    if existing is None:
        existing = PushSubscription(
            user_id=user_id,
            staff_id=staff_id,
            phone_number=phone_number,
            role=role,
            endpoint=payload.endpoint,
            p256dh=payload.keys.p256dh,
            auth=payload.keys.auth,
        )
        db.add(existing)
    else:
        existing.user_id = user_id
        existing.staff_id = staff_id
        existing.phone_number = phone_number
        existing.role = role
        existing.p256dh = payload.keys.p256dh
        existing.auth = payload.keys.auth

    await db.commit()
    return {"status": "subscribed"}


@router.post("/push/unsubscribe")
async def unsubscribe_push(
    payload: PushUnsubscribeRequest,
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    await db.execute(
        delete(PushSubscription).where(PushSubscription.endpoint == payload.endpoint)
    )
    await db.commit()
    return {"status": "unsubscribed"}


@router.post(
    "/push/test",
    dependencies=[Depends(rate_limit("push_test", limit=10, window_seconds=60))],
)
async def test_push_notification(
    payload: PushTestRequest,
    current_user: User | None = Depends(get_optional_current_user),
) -> dict[str, int | bool]:
    sent, expired = await notification_service.send_test_push(
        endpoint=payload.endpoint,
        user_id=current_user.id if current_user is not None else None,
    )
    return {
        "configured": notification_service.push_configured,
        "sent": sent,
        "expired_removed": expired,
    }
