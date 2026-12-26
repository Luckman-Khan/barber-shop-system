from datetime import date, datetime, time
from decimal import Decimal
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

from sqlalchemy import Boolean, Column, Date, DateTime, Enum, ForeignKey, Integer, Numeric, String, Table, Text, Time
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import Uuid

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.models.enums import AppointmentStatus, UserRole


class User(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "users"

    name: Mapped[str] = mapped_column(String(160), index=True, nullable=False)
    phone_number: Mapped[str] = mapped_column(String(32), unique=True, index=True, nullable=False)
    email: Mapped[str | None] = mapped_column(String(255), unique=True, index=True, nullable=True)
    google_sub: Mapped[str | None] = mapped_column(String(128), unique=True, index=True, nullable=True)
    role: Mapped[UserRole] = mapped_column(Enum(UserRole, name="user_role"), nullable=False)
    pin_hash: Mapped[str | None] = mapped_column(String(255))
    pin_failed_attempts: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    pin_locked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    token_version: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    pin_invite_token_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    pin_invite_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    staff_profile: Mapped["StaffProfile | None"] = relationship(back_populates="user")
    appointments: Mapped[list["Appointment"]] = relationship(back_populates="customer")


class StaffProfile(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "staff_profiles"

    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    bio: Mapped[str | None] = mapped_column(Text)
    photo_url: Mapped[str | None] = mapped_column(Text)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    checked_in_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    checked_out_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    specialties: Mapped[list[UUID]] = mapped_column(ARRAY(Uuid(as_uuid=True)), default=list, nullable=False)

    @property
    def checked_in_today(self) -> bool:
        today = datetime.now(ZoneInfo("Asia/Kolkata")).date()
        return self.checked_in_date == today

    @property
    def checked_out_today(self) -> bool:
        today = datetime.now(ZoneInfo("Asia/Kolkata")).date()
        return self.checked_out_date == today

    @property
    def is_available_today(self) -> bool:
        today = datetime.now(ZoneInfo("Asia/Kolkata")).date()
        return self.checked_in_date == today and self.checked_out_date != today

    user: Mapped[User] = relationship(back_populates="staff_profile", lazy="selectin")
    schedules: Mapped[list["StaffSchedule"]] = relationship(
        back_populates="staff", cascade="all, delete-orphan"
    )
    appointments: Mapped[list["Appointment"]] = relationship(back_populates="staff")


class StaffSchedule(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "staff_schedules"

    staff_id: Mapped[UUID] = mapped_column(
        ForeignKey("staff_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    day_of_week: Mapped[int] = mapped_column(Integer, nullable=False)
    start_time: Mapped[time] = mapped_column(Time, nullable=False)
    end_time: Mapped[time] = mapped_column(Time, nullable=False)
    is_off: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    staff: Mapped[StaffProfile] = relationship(back_populates="schedules")


class Service(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "services"

    name: Mapped[str] = mapped_column(String(160), nullable=False, index=True)
    duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    price: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    image_url: Mapped[str | None] = mapped_column(Text)
    category: Mapped[str | None] = mapped_column(String(80))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    appointments: Mapped[list["Appointment"]] = relationship(back_populates="service")


appointment_services = Table(
    "appointment_services",
    Base.metadata,
    Column("appointment_id", ForeignKey("appointments.id", ondelete="CASCADE"), primary_key=True),
    Column("service_id", ForeignKey("services.id", ondelete="CASCADE"), primary_key=True),
)


class Appointment(TimestampMixin, UUIDPrimaryKeyMixin, Base):
    __tablename__ = "appointments"

    customer_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    staff_id: Mapped[UUID] = mapped_column(ForeignKey("staff_profiles.id"), nullable=False, index=True)
    service_id: Mapped[UUID] = mapped_column(ForeignKey("services.id"), nullable=False, index=True)
    start_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    end_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    status: Mapped[AppointmentStatus] = mapped_column(
        Enum(AppointmentStatus, name="appointment_status"),
        default=AppointmentStatus.PENDING,
        nullable=False,
        index=True,
    )
    action_token: Mapped[str | None] = mapped_column(
        String(64), unique=True, index=True, default=lambda: uuid4().hex
    )
    cancel_token_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text)

    customer: Mapped[User] = relationship(back_populates="appointments", lazy="selectin")
    staff: Mapped[StaffProfile] = relationship(back_populates="appointments", lazy="selectin")
    service: Mapped[Service] = relationship(back_populates="appointments", lazy="selectin")
    services: Mapped[list[Service]] = relationship(
        secondary=appointment_services,
        lazy="selectin",
    )

    @property
    def total_price(self) -> Decimal:
        if self.services:
            return sum((s.price for s in self.services), Decimal("0.00"))
        return self.service.price if self.service else Decimal("0.00")

    @property
    def total_duration_minutes(self) -> int:
        if self.services:
            return sum(s.duration_minutes for s in self.services)
        return self.service.duration_minutes if self.service else 0


class PushSubscription(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "push_subscriptions"

    user_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True
    )
    staff_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("staff_profiles.id", ondelete="CASCADE"), nullable=True, index=True
    )
    phone_number: Mapped[str | None] = mapped_column(String(32), nullable=True, index=True)
    role: Mapped[str] = mapped_column(String(20), nullable=False, default="CUSTOMER")
    endpoint: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    p256dh: Mapped[str] = mapped_column(Text, nullable=False)
    auth: Mapped[str] = mapped_column(Text, nullable=False)


class ShopSettingsModel(Base):
    __tablename__ = "shop_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    shop_name: Mapped[str] = mapped_column(String(160), default="Blade & Chair", nullable=False)
    open_time: Mapped[str] = mapped_column(String(8), default="09:00", nullable=False)
    close_time: Mapped[str] = mapped_column(String(8), default="19:00", nullable=False)
    closed_days: Mapped[list[int]] = mapped_column(ARRAY(Integer), default=lambda: [0], nullable=False)
    lunch_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    lunch_start: Mapped[str] = mapped_column(String(8), default="13:00", nullable=False)
    lunch_end: Mapped[str] = mapped_column(String(8), default="13:30", nullable=False)
    slot_duration_minutes: Mapped[int] = mapped_column(Integer, default=30, nullable=False)
    buffer_minutes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    pending_expiry_minutes: Mapped[int] = mapped_column(Integer, default=10, nullable=False)
    require_google_for_booking: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    shop_opened_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    shop_closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    planned_close_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
