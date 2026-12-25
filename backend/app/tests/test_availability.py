from datetime import datetime, timezone

from app.services.availability import TimeRange, expand_slots, subtract_many


def dt(hour: int, minute: int = 0) -> datetime:
    return datetime(2026, 8, 17, hour, minute, tzinfo=timezone.utc)


def test_subtract_many_splits_working_day_around_booking_and_break() -> None:
    open_ranges = [TimeRange(dt(9), dt(12))]
    blockers = [TimeRange(dt(10), dt(10, 30)), TimeRange(dt(11), dt(11, 15))]

    result = subtract_many(open_ranges, blockers)

    assert result == [
        TimeRange(dt(9), dt(10)),
        TimeRange(dt(10, 30), dt(11)),
        TimeRange(dt(11, 15), dt(12)),
    ]


def test_expand_slots_uses_service_duration_as_granularity() -> None:
    result = expand_slots([TimeRange(dt(9), dt(10, 30))], duration=dt(0, 45) - dt(0))

    assert result == [
        TimeRange(dt(9), dt(9, 45)),
        TimeRange(dt(9, 45), dt(10, 30)),
    ]


def test_blocking_statuses_includes_completed_confirmed_not_pending() -> None:
    from app.models.enums import AppointmentStatus
    from app.services.availability import BLOCKING_STATUSES, MAX_BOOKING_DAYS, PENDING_EXPIRY_MINUTES

    assert MAX_BOOKING_DAYS == 0
    assert PENDING_EXPIRY_MINUTES == 10
    assert AppointmentStatus.COMPLETED in BLOCKING_STATUSES
    assert AppointmentStatus.CONFIRMED in BLOCKING_STATUSES
    # Queue mode: PENDING requests must not block open slots
    assert AppointmentStatus.PENDING not in BLOCKING_STATUSES


def test_build_staff_timeline_slots_preserves_gaps_and_buffer() -> None:
    from datetime import date, timedelta
    from uuid import uuid4
    from app.models.entities import Appointment, ShopSettingsModel
    from app.models.enums import AppointmentStatus
    from app.services.availability import build_staff_timeline_slots, combine_ist
    from datetime import time

    today = date(2026, 12, 25)
    opened = combine_ist(today, time(10, 0))
    closed = combine_ist(today, time(15, 0))
    settings = ShopSettingsModel(
        id=1,
        slot_duration_minutes=30,
        buffer_minutes=5,
        pending_expiry_minutes=10,
        lunch_enabled=False,
        shop_opened_at=opened,
        planned_close_at=closed,
    )
    now_utc = combine_ist(today, time(10, 2))
    appt1 = Appointment(
        id=uuid4(),
        customer_id=uuid4(),
        staff_id=uuid4(),
        service_id=uuid4(),
        start_time=combine_ist(today, time(11, 0)),
        end_time=combine_ist(today, time(11, 30)),
        status=AppointmentStatus.CONFIRMED,
        created_at=now_utc,
        updated_at=now_utc,
    )
    slots = build_staff_timeline_slots(
        target_date=today,
        shop_settings=settings,
        appointments=[appt1],
        now_utc=now_utc,
    )
    statuses = [s[2] for s in slots]
    assert "booked" in statuses
    assert "available" in statuses
    # Open slot after appt1 must respect 5-min buffer (starts >= 11:35)
    after_booked = [s for s in slots if s[2] == "available" and s[0] > appt1.start_time]
    assert after_booked
    assert after_booked[0][0] >= appt1.end_time + timedelta(minutes=5)

    # Past unbooked gap between 10:00 and 11:00 must emit a "past" slot
    past_now_utc = combine_ist(today, time(12, 0))
    slots_later = build_staff_timeline_slots(
        target_date=today,
        shop_settings=settings,
        appointments=[appt1],
        now_utc=past_now_utc,
    )
    past_slots = [s for s in slots_later if s[2] == "past"]
    assert past_slots
    assert past_slots[0][0] == opened

    # Queue mode: a PENDING request must NOT block future open slots
    pending_appt = Appointment(
        id=uuid4(),
        customer_id=uuid4(),
        staff_id=uuid4(),
        service_id=uuid4(),
        start_time=combine_ist(today, time(12, 0)),
        end_time=combine_ist(today, time(12, 30)),
        status=AppointmentStatus.PENDING,
        created_at=now_utc,
        updated_at=now_utc,
    )
    slots_with_pending = build_staff_timeline_slots(
        target_date=today,
        shop_settings=settings,
        appointments=[pending_appt],
        now_utc=now_utc,
    )
    # 12:00 slot must still be open for queue-style booking even while PENDING exists
    open_at_noon = [
        s for s in slots_with_pending
        if s[2] == "available" and s[0] <= combine_ist(today, time(12, 0)) < s[1]
    ]
    assert open_at_noon

