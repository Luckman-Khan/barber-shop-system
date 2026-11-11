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


def test_blocking_statuses_includes_completed_confirmed_pending() -> None:
    from app.models.enums import AppointmentStatus
    from app.services.availability import BLOCKING_STATUSES, MAX_BOOKING_DAYS

    assert MAX_BOOKING_DAYS == 6
    assert AppointmentStatus.COMPLETED in BLOCKING_STATUSES
    assert AppointmentStatus.CONFIRMED in BLOCKING_STATUSES
    assert AppointmentStatus.PENDING in BLOCKING_STATUSES

