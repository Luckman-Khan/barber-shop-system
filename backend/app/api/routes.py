from datetime import date, datetime, time, timedelta, timezone
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import selectinload

from app.core.security import create_access_token, hash_pin, require_roles, verify_pin
from app.db.session import get_db
from app.models.entities import Appointment, Service, StaffProfile, StaffSchedule, User
from app.models.enums import AppointmentStatus, UserRole
from app.schemas.api import (
    ActionResponse,
    AppointmentRead,
    AppointmentStatusUpdate,
    AvailabilitySlot,
    BookingCreate,
    CustomerCancelRequest,
    DailyScheduleResponse,
    ManualBusyCreate,
    ServiceCreate,
    ServiceRead,
    StaffRead,
    StaffScheduleCreate,
    StaffScheduleRead,
    TokenResponse,
    PINLogin,
    PINSetup,
    PINStatusResponse,
    normalize_indian_mobile_number,
)
from app.services.availability import (
    IST,
    WALK_IN_SERVICE_ID,
    assert_booking_slot_available,
    calculate_availability,
    ensure_utc,
    get_or_create_special_service,
    get_service_or_404,
    get_staff_or_404,
)
from app.services.notifications import notification_service


router = APIRouter()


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
    target_date: date = Query(alias="date"),
    db: AsyncSession = Depends(get_db),
) -> list[AvailabilitySlot]:
    slots = await calculate_availability(
        db, staff_id=staff_id, service_id=service_id, target_date=target_date
    )
    return [AvailabilitySlot(start_time=slot.start, end_time=slot.end) for slot in slots]


@router.post("/appointments/book", response_model=AppointmentRead, status_code=201)
async def book_appointment(
    payload: BookingCreate, db: AsyncSession = Depends(get_db)
) -> Appointment:
    service = await get_service_or_404(db, payload.service_id)
    staff = await get_staff_or_404(db, payload.staff_id)
    start_time = ensure_utc(payload.start_time)
    end_time = start_time + timedelta(minutes=service.duration_minutes)

    await assert_booking_slot_available(
        db, staff_id=payload.staff_id, start_time=start_time, end_time=end_time
    )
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

    appointment = Appointment(
        customer=customer,
        staff=staff,
        service=service,
        start_time=start_time,
        end_time=end_time,
        status=AppointmentStatus.PENDING,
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
    await notification_service.dispatch_staff_request(appointment)
    return appointment


@router.post("/appointments/actions/{token}/accept", response_model=ActionResponse)
async def accept_appointment(token: str, db: AsyncSession = Depends(get_db)) -> ActionResponse:
    appointment = await _apply_token_action(db, token, AppointmentStatus.CONFIRMED)
    await notification_service.dispatch_customer_update(appointment)
    return ActionResponse(
        appointment_id=appointment.id,
        status=appointment.status,
        message="Appointment confirmed",
    )


@router.post("/appointments/actions/{token}/decline", response_model=ActionResponse)
async def decline_appointment(token: str, db: AsyncSession = Depends(get_db)) -> ActionResponse:
    appointment = await _apply_token_action(db, token, AppointmentStatus.DECLINED)
    await notification_service.dispatch_customer_update(appointment)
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
    day_start = datetime.combine(target_date, time.min, tzinfo=IST).astimezone(timezone.utc)
    day_end = day_start + timedelta(days=1)
    
    query = (
        select(Appointment)
        .options(
            selectinload(Appointment.customer),
            selectinload(Appointment.service),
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


@router.patch("/admin/appointments/{appointment_id}/status", response_model=AppointmentRead)
async def update_appointment_status(
    appointment_id: UUID,
    payload: AppointmentStatusUpdate,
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
    appointment = await db.scalar(
        select(Appointment).where(Appointment.id == appointment_id).with_for_update()
    )
    if appointment is None:
        raise HTTPException(status_code=404, detail="Appointment not found")

    # Staff can only update their own appointments
    if current_user.role == UserRole.STAFF:
        staff_profile = await db.scalar(
            select(StaffProfile).where(StaffProfile.user_id == current_user.id)
        )
        if staff_profile is None or appointment.staff_id != staff_profile.id:
            raise HTTPException(status_code=403, detail="Staff can only modify their own assigned appointments")

    appointment.status = payload.status
    appointment.action_token = None
    await db.commit()
    return await _load_appointment(db, appointment_id)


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
    else:
        if payload.staff_id is None:
            raise HTTPException(status_code=400, detail="staff_id is required for admin")
        staff = await get_staff_or_404(db, payload.staff_id)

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
    await db.commit()
    return await _load_appointment(db, appointment.id)


@router.get("/appointments/by-phone", response_model=list[AppointmentRead])
async def appointments_by_phone(
    phone_number: str = Query(min_length=10, max_length=32),
    db: AsyncSession = Depends(get_db),
) -> list[Appointment]:
    try:
        normalized_phone = normalize_indian_mobile_number(phone_number)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    customer = await db.scalar(select(User).where(User.phone_number == normalized_phone))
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
            .where(Appointment.customer_id == customer.id)
            .order_by(Appointment.start_time.desc())
        )
    )


@router.post("/appointments/{appointment_id}/cancel", response_model=AppointmentRead)
async def cancel_customer_appointment(
    appointment_id: UUID,
    payload: CustomerCancelRequest,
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
    if appointment.customer.phone_number != payload.phone_number:
        raise HTTPException(status_code=403, detail="Phone number does not match this appointment")
    if appointment.status not in {AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED}:
        raise HTTPException(status_code=400, detail="Only pending or confirmed appointments can be cancelled")

    appointment.status = AppointmentStatus.CANCELLED
    appointment.action_token = None
    await db.commit()
    return await _load_appointment(db, appointment_id)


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


@router.get("/customer/my-appointments", response_model=list[AppointmentRead])
async def my_appointments(
    current_user: User = Depends(require_roles(UserRole.CUSTOMER, UserRole.ADMIN, UserRole.STAFF)),
    db: AsyncSession = Depends(get_db),
) -> list[Appointment]:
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


@router.get("/auth/pin/status", response_model=PINStatusResponse)
async def pin_status(
    phone_number: str = Query(min_length=10, max_length=32),
    db: AsyncSession = Depends(get_db),
) -> PINStatusResponse:
    try:
        normalized_phone = normalize_indian_mobile_number(phone_number)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    user = await db.scalar(
        select(User).where(User.phone_number == normalized_phone)
    )
    if user is None or user.role not in {UserRole.ADMIN, UserRole.STAFF}:
        return PINStatusResponse(exists=False, has_pin=False)
    return PINStatusResponse(
        exists=True,
        has_pin=user.pin_hash is not None,
        name=user.name,
        role=user.role,
    )


@router.post("/auth/pin/setup", response_model=TokenResponse)
async def pin_setup(payload: PINSetup, db: AsyncSession = Depends(get_db)) -> TokenResponse:
    user = await db.scalar(
        select(User).where(User.phone_number == payload.phone_number.strip()).with_for_update()
    )
    if user is None or user.role not in {UserRole.ADMIN, UserRole.STAFF}:
        raise HTTPException(status_code=404, detail="No staff or owner account found for this phone number")
    if user.pin_hash is not None:
        raise HTTPException(status_code=409, detail="PIN is already set up. Please sign in with your PIN.")

    user.pin_hash = hash_pin(payload.pin)
    user.pin_failed_attempts = 0
    user.pin_locked_until = None
    await db.commit()
    return TokenResponse(access_token=create_access_token(user.id, user.role), user=user)


@router.post("/auth/pin/login", response_model=TokenResponse)
async def pin_login(payload: PINLogin, db: AsyncSession = Depends(get_db)) -> TokenResponse:
    now = datetime.now(timezone.utc)
    user = await db.scalar(
        select(User).where(User.phone_number == payload.phone_number.strip()).with_for_update()
    )
    if user is None or user.role not in {UserRole.ADMIN, UserRole.STAFF} or user.pin_hash is None:
        raise HTTPException(status_code=401, detail="Invalid phone number or PIN")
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
    return TokenResponse(access_token=create_access_token(user.id, user.role), user=user)


async def _apply_token_action(
    db: AsyncSession, token: str, new_status: AppointmentStatus
) -> Appointment:
    appointment = await db.scalar(
        select(Appointment)
        .options(
            selectinload(Appointment.customer),
            selectinload(Appointment.service),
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
    await db.commit()
    return await _load_appointment(db, appointment.id)


async def _load_appointment(db: AsyncSession, appointment_id: UUID) -> Appointment:
    appointment = await db.scalar(
        select(Appointment)
        .options(
            selectinload(Appointment.customer),
            selectinload(Appointment.service),
            selectinload(Appointment.staff).selectinload(StaffProfile.user),
        )
        .where(Appointment.id == appointment_id)
    )
    if appointment is None:
        raise HTTPException(status_code=404, detail="Appointment not found")
    return appointment
