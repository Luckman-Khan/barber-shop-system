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
        raise ValueError("Enter a valid Indian mobile number, for example +919876543210")
    return f"+91{national_number}"


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    phone_number: str
    role: UserRole


class ServiceCreate(BaseModel):
    name: str
    duration_minutes: int = Field(gt=0, le=480)
    price: Decimal = Field(max_digits=10, decimal_places=2)
    description: str = ""
    is_active: bool = True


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
    is_active: bool
    specialties: list[UUID]
    schedules: list[StaffScheduleRead] = []


class AvailabilitySlot(BaseModel):
    start_time: datetime
    end_time: datetime


class BookingCreate(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    phone: str = Field(min_length=6, max_length=32)
    service_id: UUID | None = None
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


class AppointmentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    customer: UserRead
    staff_id: UUID
    service: ServiceRead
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


class PINStatusResponse(BaseModel):
    exists: bool
    has_pin: bool
    name: str | None = None
    role: UserRole | None = None
