from datetime import date, datetime, time
from decimal import Decimal
import re
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.enums import AppointmentStatus, UserRole


INDIAN_MOBILE_PATTERN = re.compile(r"^[6-9]\d{9}$")


def normalize_indian_mobile_number(value: str) -> str:
    compact = re.sub(r"[\s()-]", "", value)
    if compact.startswith("+91"):
        national_number = compact[3:]
    elif compact.startswith("91") and len(compact) == 12:
        national_number = compact[2:]
    else:
        national_number = compact

    if not INDIAN_MOBILE_PATTERN.fullmatch(national_number):
        raise ValueError("Enter a valid Indian mobile number")
    return f"+91{national_number}"


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    phone_number: str
    email: str | None = None
    role: UserRole


class ServiceCreate(BaseModel):
    name: str
    duration_minutes: int = Field(gt=0, le=480)
    price: Decimal = Field(max_digits=10, decimal_places=2)
    description: str = ""
    image_url: str | None = None
    category: str | None = None
    is_active: bool = True


class ServiceUpdate(BaseModel):
    name: str | None = None
    duration_minutes: int | None = Field(default=None, gt=0, le=480)
    price: Decimal | None = Field(default=None, max_digits=10, decimal_places=2)
    description: str | None = None
    image_url: str | None = None
    category: str | None = None
    is_active: bool | None = None


class ServiceRead(ServiceCreate):
    model_config = ConfigDict(from_attributes=True)

    id: UUID


class StaffScheduleCreate(BaseModel):
    staff_id: UUID
    day_of_week: int = Field(ge=0, le=6)
    start_time: time
    end_time: time
    is_off: bool = False


class StaffScheduleRead(StaffScheduleCreate):
    model_config = ConfigDict(from_attributes=True)

    id: UUID


class StaffRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user: UserRead
    bio: str | None
    photo_url: str | None = None
    is_active: bool
    is_available_today: bool = False
    checked_in_today: bool = False
    checked_out_today: bool = False
    specialties: list[UUID]
    schedules: list[StaffScheduleRead] = []


class StaffCreate(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    phone_number: str = Field(min_length=10, max_length=32)
    email: str | None = Field(default=None, max_length=255)
    bio: str | None = None
    photo_url: str | None = None

    @field_validator("phone_number")
    @classmethod
    def validate_indian_mobile_number(cls, value: str) -> str:
        return normalize_indian_mobile_number(value)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip().lower()
        return cleaned or None


class StaffUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=160)
    phone_number: str | None = Field(default=None, min_length=10, max_length=32)
    email: str | None = Field(default=None, max_length=255)
    bio: str | None = None
    photo_url: str | None = None

    @field_validator("phone_number")
    @classmethod
    def validate_indian_mobile_number(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return normalize_indian_mobile_number(value)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip().lower()
        return cleaned or None


class AvailabilitySlot(BaseModel):
    start_time: datetime
    end_time: datetime


class BookingCreate(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    phone: str = Field(min_length=6, max_length=32)
    service_id: UUID | None = None
    service_ids: list[UUID] | None = None
    staff_id: UUID
    start_time: datetime
    notes: str | None = None

    @field_validator("phone")
    @classmethod
    def validate_indian_mobile_number(cls, value: str) -> str:
        return normalize_indian_mobile_number(value)


class ManualBusyCreate(BaseModel):
    staff_id: UUID | None = None
    duration_minutes: int = Field(ge=5, le=240)
    customer_name: str | None = None
    notes: str | None = None


class CustomerCancelRequest(BaseModel):
    phone_number: str = Field(min_length=10, max_length=32)

    @field_validator("phone_number")
    @classmethod
    def validate_indian_mobile_number(cls, value: str) -> str:
        return normalize_indian_mobile_number(value)


class DeviceBookingsLookup(BaseModel):
    appointment_ids: list[UUID] = Field(default_factory=list, max_length=50)
    phone_number: str = Field(min_length=10, max_length=32)

    @field_validator("phone_number")
    @classmethod
    def validate_indian_mobile_number(cls, value: str) -> str:
        return normalize_indian_mobile_number(value)


class AppointmentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    customer: UserRead
    staff_id: UUID
    service: ServiceRead
    services: list[ServiceRead] = []
    total_price: Decimal | None = None
    total_duration_minutes: int | None = None
    start_time: datetime
    end_time: datetime
    status: AppointmentStatus
    notes: str | None
    created_at: datetime
    updated_at: datetime


class AppointmentStatusUpdate(BaseModel):
    status: AppointmentStatus


class DailyScheduleResponse(BaseModel):
    date: date
    appointments: list[AppointmentRead]


class ActionResponse(BaseModel):
    appointment_id: UUID
    status: AppointmentStatus
    message: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserRead


class PINLogin(BaseModel):
    phone_number: str = Field(min_length=10, max_length=32)
    pin: str = Field(pattern=r"^\d{4}$")

    @field_validator("phone_number")
    @classmethod
    def validate_indian_mobile_number(cls, value: str) -> str:
        return normalize_indian_mobile_number(value)


class PINSetup(BaseModel):
    phone_number: str = Field(min_length=10, max_length=32)
    pin: str = Field(pattern=r"^\d{4}$")

    @field_validator("phone_number")
    @classmethod
    def validate_indian_mobile_number(cls, value: str) -> str:
        return normalize_indian_mobile_number(value)


class GoogleLoginRequest(BaseModel):
    credential: str = Field(min_length=20)


class PINStatusResponse(BaseModel):
    exists: bool
    has_pin: bool
    name: str | None = None
    role: UserRole | None = None


class LunchBreakSchema(BaseModel):
    enabled: bool = True
    start_time: str = Field(default="13:00", pattern=r"^\d{2}:\d{2}$")
    end_time: str = Field(default="13:30", pattern=r"^\d{2}:\d{2}$")


class ShopSettingsSchema(BaseModel):
    shop_name: str = Field(default="Blade & Chair", min_length=1, max_length=160)
    open_time: str = Field(default="09:00", pattern=r"^\d{2}:\d{2}$")
    close_time: str = Field(default="19:00", pattern=r"^\d{2}:\d{2}$")
    closed_days: list[int] = Field(default_factory=lambda: [0])
    lunch_break: LunchBreakSchema = Field(default_factory=LunchBreakSchema)
    slot_duration_minutes: int = Field(default=30, ge=5, le=120)
    is_shop_open: bool = False
    shop_opened_at: datetime | None = None
    effective_close_at: datetime | None = None
    planned_close_at: datetime | None = None


class ShopOpenRequest(BaseModel):
    planned_close_time: str | None = Field(default=None, pattern=r"^\d{2}:\d{2}$")


class ShopCloseTimeRequest(BaseModel):
    planned_close_time: str | None = Field(default=None, pattern=r"^\d{2}:\d{2}$")
