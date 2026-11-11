from datetime import date, datetime, time
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import AppointmentStatus, UserRole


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
    service_id: UUID
    staff_id: UUID
    start_time: datetime
    notes: str | None = None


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
