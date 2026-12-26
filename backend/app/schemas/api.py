from datetime import date, datetime, time
from decimal import Decimal
import re
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.enums import AppointmentStatus, UserRole


INDIAN_MOBILE_PATTERN = re.compile(r"^[6-9]\d{9}$")
MAX_IMAGE_DATA_URL_BYTES = 500 * 1024
ALLOWED_DATA_IMAGE_PREFIX = re.compile(r"^data:image/(png|jpeg|jpg|webp);base64,", re.IGNORECASE)


def validate_safe_image_url(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    if cleaned.startswith("/") and not cleaned.startswith("//"):
        if len(cleaned) > 512:
            raise ValueError("Image path is too long")
        return cleaned
    if cleaned.lower().startswith(("https://", "http://")):
        if len(cleaned) > 2048:
            raise ValueError("Image URL is too long")
        return cleaned
    if ALLOWED_DATA_IMAGE_PREFIX.match(cleaned):
        if len(cleaned.encode("utf-8")) > MAX_IMAGE_DATA_URL_BYTES:
            raise ValueError("Uploaded image must be smaller than 500 KB")
        return cleaned
    raise ValueError("Image must be a relative path, http(s) URL, or PNG/JPEG/WebP image under 500 KB")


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
    name: str = Field(min_length=1, max_length=160)
    duration_minutes: int = Field(gt=0, le=480)
    price: Decimal = Field(ge=0, max_digits=10, decimal_places=2)
    description: str = ""
    image_url: str | None = None
    category: str | None = None
    is_active: bool = True

    @field_validator("image_url")
    @classmethod
    def check_image_url(cls, value: str | None) -> str | None:
        return validate_safe_image_url(value)


class ServiceUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=160)
    duration_minutes: int | None = Field(default=None, gt=0, le=480)
    price: Decimal | None = Field(default=None, ge=0, max_digits=10, decimal_places=2)
    description: str | None = None
    image_url: str | None = None
    category: str | None = None
    is_active: bool | None = None

    @field_validator("image_url")
    @classmethod
    def check_image_url(cls, value: str | None) -> str | None:
        return validate_safe_image_url(value)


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
    invite_code: str | None = None


class StaffInviteResponse(BaseModel):
    staff_id: UUID
    invite_code: str
    expires_at: datetime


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

    @field_validator("photo_url")
    @classmethod
    def check_photo_url(cls, value: str | None) -> str | None:
        return validate_safe_image_url(value)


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

    @field_validator("photo_url")
    @classmethod
    def check_photo_url(cls, value: str | None) -> str | None:
        return validate_safe_image_url(value)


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
    phone_number: str | None = Field(default=None, min_length=10, max_length=32)
    customer_token: str | None = Field(default=None, max_length=128)

    @field_validator("phone_number")
    @classmethod
    def validate_indian_mobile_number(cls, value: str | None) -> str | None:
        if value is None or not value.strip():
            return None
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
    customer_token: str | None = None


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
    invite_code: str | None = Field(default=None, max_length=32)

    @field_validator("phone_number")
    @classmethod
    def validate_indian_mobile_number(cls, value: str) -> str:
        return normalize_indian_mobile_number(value)


class GoogleLoginRequest(BaseModel):
    credential: str = Field(min_length=20)


class PINStatusResponse(BaseModel):
    exists: bool
    has_pin: bool
    requires_invite: bool = False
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
    buffer_minutes: int = Field(default=0, ge=0, le=60)
    pending_expiry_minutes: int = Field(default=10, ge=1, le=120)
    require_google_for_booking: bool = True
    is_shop_open: bool = False
    shop_opened_at: datetime | None = None
    effective_close_at: datetime | None = None
    planned_close_at: datetime | None = None
    server_time: datetime | None = None


class TimelineSlotRead(BaseModel):
    start_time: datetime
    end_time: datetime
    status: str
    appointment_id: UUID | None = None


class StaffTimelineRead(BaseModel):
    staff_id: UUID
    slots: list[TimelineSlotRead]


class StaffTimelinesResponse(BaseModel):
    date: date
    server_time: datetime
    timelines: list[StaffTimelineRead]


class ShopOpenRequest(BaseModel):
    planned_close_time: str | None = Field(default=None, pattern=r"^\d{2}:\d{2}$")


class ShopCloseTimeRequest(BaseModel):
    planned_close_time: str | None = Field(default=None, pattern=r"^\d{2}:\d{2}$")


class PushSubscriptionKeys(BaseModel):
    p256dh: str = Field(min_length=10, max_length=512)
    auth: str = Field(min_length=8, max_length=256)


class PushSubscribeRequest(BaseModel):
    endpoint: str = Field(min_length=10, max_length=2048)
    keys: PushSubscriptionKeys
    phone_number: str | None = Field(default=None, max_length=32)

    @field_validator("phone_number")
    @classmethod
    def normalize_optional_phone(cls, value: str | None) -> str | None:
        if value is None or not value.strip():
            return None
        return normalize_indian_mobile_number(value)


class PushUnsubscribeRequest(BaseModel):
    endpoint: str = Field(min_length=10, max_length=2048)


class PushTestRequest(BaseModel):
    endpoint: str | None = Field(default=None, max_length=2048)


class VapidPublicKeyResponse(BaseModel):
    enabled: bool
    public_key: str | None = None
