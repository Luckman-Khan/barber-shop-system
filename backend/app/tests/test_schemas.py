from datetime import datetime, timezone
from decimal import Decimal
from uuid import uuid4

import pytest
from pydantic import ValidationError

from app.schemas.api import BookingCreate, ServiceCreate


def test_service_create_validation() -> None:
    service = ServiceCreate(
        name="Classic Haircut",
        duration_minutes=30,
        price=Decimal("35.00"),
        description="Standard haircut",
        is_active=True,
    )
    assert service.duration_minutes == 30
    assert service.price == Decimal("35.00")

    with pytest.raises(ValidationError):
        ServiceCreate(
            name="Invalid Service",
            duration_minutes=0,  # must be gt 0
            price=Decimal("10.00"),
        )

    with pytest.raises(ValidationError):
        ServiceCreate(
            name="Negative Price",
            duration_minutes=30,
            price=Decimal("-5.00"),
        )

    with pytest.raises(ValidationError):
        ServiceCreate(
            name="Unsafe Image",
            duration_minutes=30,
            price=Decimal("100.00"),
            image_url="javascript:alert(1)",
        )


def test_booking_create_validation() -> None:
    booking = BookingCreate(
        name="John Doe",
        phone="9876543210",
        service_id=uuid4(),
        staff_id=uuid4(),
        start_time=datetime(2026, 8, 18, 10, 0, tzinfo=timezone.utc),
        notes="First time customer",
    )
    assert booking.name == "John Doe"
    assert booking.phone == "+919876543210"

    with pytest.raises(ValidationError):
        BookingCreate(
            name="",
            phone="+15551234567",
            service_id=uuid4(),
            staff_id=uuid4(),
            start_time=datetime(2026, 8, 18, 10, 0, tzinfo=timezone.utc),
        )

    with pytest.raises(ValidationError):
        BookingCreate(
            name="John Doe",
            phone="1234567890",
            service_id=uuid4(),
            staff_id=uuid4(),
            start_time=datetime(2026, 8, 18, 10, 0, tzinfo=timezone.utc),
        )
