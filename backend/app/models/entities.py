from datetime import datetime, time
from decimal import Decimal
from uuid import UUID, uuid4

from sqlalchemy import Boolean, DateTime, Enum, ForeignKey, Integer, Numeric, String, Text, Time
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import Uuid

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.models.enums import AppointmentStatus, UserRole


class User(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "users"

    name: Mapped[str] = mapped_column(String(160), index=True, nullable=False)
    phone_number: Mapped[str] = mapped_column(String(32), unique=True, index=True, nullable=False)
    role: Mapped[UserRole] = mapped_column(Enum(UserRole, name="user_role"), nullable=False)
    pin_hash: Mapped[str | None] = mapped_column(String(255))
    pin_failed_attempts: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    pin_locked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    staff_profile: Mapped["StaffProfile | None"] = relationship(back_populates="user")
    appointments: Mapped[list["Appointment"]] = relationship(back_populates="customer")


class StaffProfile(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "staff_profiles"

    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    bio: Mapped[str | None] = mapped_column(Text)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    specialties: Mapped[list[UUID]] = mapped_column(ARRAY(Uuid(as_uuid=True)), default=list, nullable=False)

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
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    appointments: Mapped[list["Appointment"]] = relationship(back_populates="service")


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
    notes: Mapped[str | None] = mapped_column(Text)

    customer: Mapped[User] = relationship(back_populates="appointments", lazy="selectin")
    staff: Mapped[StaffProfile] = relationship(back_populates="appointments", lazy="selectin")
    service: Mapped[Service] = relationship(back_populates="appointments", lazy="selectin")
