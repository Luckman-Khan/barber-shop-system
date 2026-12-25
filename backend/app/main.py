from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.api.routes import router
from app.core.config import get_settings
from app.db.seed import ensure_beard_services
from app.db.session import AsyncSessionLocal, engine


@asynccontextmanager
async def lifespan(_: FastAPI):
    async with engine.begin() as conn:
        await conn.execute(
            text(
                "ALTER TABLE IF EXISTS shop_settings "
                "ADD COLUMN IF NOT EXISTS shop_opened_at TIMESTAMPTZ, "
                "ADD COLUMN IF NOT EXISTS shop_closed_at TIMESTAMPTZ, "
                "ADD COLUMN IF NOT EXISTS planned_close_at TIMESTAMPTZ"
            )
        )
        await conn.execute(
            text(
                "ALTER TABLE IF EXISTS users "
                "ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0, "
                "ADD COLUMN IF NOT EXISTS email VARCHAR(255), "
                "ADD COLUMN IF NOT EXISTS google_sub VARCHAR(128)"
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
    async with AsyncSessionLocal() as session:
        await ensure_beard_services(session)
    yield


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
