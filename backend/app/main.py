import asyncio
from contextlib import asynccontextmanager, suppress
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.api.routes import router
from app.core.config import get_settings
from app.core.events import event_hub
from app.db.seed import ensure_beard_services, ensure_hairstyle_images
from app.db.session import AsyncSessionLocal, engine
from app.services.availability import expire_stale_pending_appointments

logger = logging.getLogger(__name__)


async def _pending_expiry_loop(interval_seconds: int = 60) -> None:
    while True:
        await asyncio.sleep(interval_seconds)
        try:
            async with AsyncSessionLocal() as session:
                expired = await expire_stale_pending_appointments(session)
                if expired > 0:
                    await session.commit()
                    await event_hub.publish("booking_updated")
                    logger.info("Auto-expired %d stale pending appointment(s).", expired)
        except Exception:
            logger.exception("Error in pending appointment expiry worker.")


@asynccontextmanager
async def lifespan(_: FastAPI):
    async with engine.begin() as conn:
        await conn.execute(
            text(
                "ALTER TABLE IF EXISTS shop_settings "
                "ADD COLUMN IF NOT EXISTS shop_opened_at TIMESTAMPTZ, "
                "ADD COLUMN IF NOT EXISTS shop_closed_at TIMESTAMPTZ, "
                "ADD COLUMN IF NOT EXISTS planned_close_at TIMESTAMPTZ, "
                "ADD COLUMN IF NOT EXISTS buffer_minutes INTEGER NOT NULL DEFAULT 0, "
                "ADD COLUMN IF NOT EXISTS pending_expiry_minutes INTEGER NOT NULL DEFAULT 10, "
                "ADD COLUMN IF NOT EXISTS require_google_for_booking BOOLEAN NOT NULL DEFAULT TRUE"
            )
        )
        # Queue mode: allow multiple PENDING requests per slot; only CONFIRMED/COMPLETED block overlaps.
        await conn.execute(
            text(
                """
                DO $$
                BEGIN
                    IF EXISTS (
                        SELECT 1 FROM pg_constraint
                        WHERE conname = 'no_overlapping_staff_appointments'
                          AND pg_get_constraintdef(oid) LIKE '%PENDING%'
                    ) THEN
                        ALTER TABLE appointments DROP CONSTRAINT no_overlapping_staff_appointments;
                        ALTER TABLE appointments
                        ADD CONSTRAINT no_overlapping_staff_appointments
                        EXCLUDE USING gist (
                            staff_id WITH =,
                            tstzrange(start_time, end_time, '[)') WITH &&
                        )
                        WHERE (status IN ('CONFIRMED', 'COMPLETED'));
                    END IF;
                END $$;
                """
            )
        )
        await conn.execute(
            text(
                "ALTER TABLE IF EXISTS users "
                "ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0, "
                "ADD COLUMN IF NOT EXISTS email VARCHAR(255), "
                "ADD COLUMN IF NOT EXISTS google_sub VARCHAR(128), "
                "ADD COLUMN IF NOT EXISTS pin_invite_token_hash VARCHAR(64), "
                "ADD COLUMN IF NOT EXISTS pin_invite_expires_at TIMESTAMPTZ"
            )
        )
        await conn.execute(
            text(
                "ALTER TABLE IF EXISTS appointments "
                "ADD COLUMN IF NOT EXISTS cancel_token_hash VARCHAR(64)"
            )
        )
        await conn.execute(
            text(
                "CREATE UNIQUE INDEX IF NOT EXISTS ix_users_email ON users (email) WHERE email IS NOT NULL"
            )
        )
        await conn.execute(
            text(
                "CREATE UNIQUE INDEX IF NOT EXISTS ix_users_google_sub ON users (google_sub) WHERE google_sub IS NOT NULL"
            )
        )
        await conn.execute(
            text(
                "CREATE TABLE IF NOT EXISTS appointment_services ("
                "appointment_id UUID NOT NULL REFERENCES appointments(id) ON DELETE CASCADE, "
                "service_id UUID NOT NULL REFERENCES services(id) ON DELETE CASCADE, "
                "PRIMARY KEY (appointment_id, service_id))"
            )
        )
        await conn.execute(
            text(
                "CREATE TABLE IF NOT EXISTS push_subscriptions ("
                "id UUID PRIMARY KEY, "
                "created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), "
                "updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), "
                "user_id UUID REFERENCES users(id) ON DELETE CASCADE, "
                "staff_id UUID REFERENCES staff_profiles(id) ON DELETE CASCADE, "
                "phone_number VARCHAR(32), "
                "role VARCHAR(20) NOT NULL DEFAULT 'CUSTOMER', "
                "endpoint TEXT NOT NULL UNIQUE, "
                "p256dh TEXT NOT NULL, "
                "auth TEXT NOT NULL)"
            )
        )
        await conn.execute(
            text("CREATE INDEX IF NOT EXISTS ix_push_subscriptions_user_id ON push_subscriptions (user_id)")
        )
        await conn.execute(
            text("CREATE INDEX IF NOT EXISTS ix_push_subscriptions_staff_id ON push_subscriptions (staff_id)")
        )
        await conn.execute(
            text("CREATE INDEX IF NOT EXISTS ix_push_subscriptions_phone_number ON push_subscriptions (phone_number)")
        )
    async with AsyncSessionLocal() as session:
        await ensure_hairstyle_images(session)
        await ensure_beard_services(session)

    expiry_task = asyncio.create_task(_pending_expiry_loop(60))
    try:
        yield
    finally:
        expiry_task.cancel()
        with suppress(asyncio.CancelledError):
            await expiry_task


settings = get_settings()
allowed_origins = [
    origin.strip()
    for origin in settings.cors_origins.split(",")
    if origin.strip()
]

app = FastAPI(title=settings.app_name, lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(router, prefix=settings.api_prefix)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}
