from functools import lru_cache
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

from pydantic import AnyHttpUrl, Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "Barber Shop Booking API"
    environment: str = "development"
    api_prefix: str = "/api/v1"
    database_url: str = Field(
        default="postgresql+asyncpg://postgres:postgres@localhost:5432/barber_shop"
    )
    jwt_secret_key: str = "dev-secret-change-me"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60 * 24
    public_api_base_url: AnyHttpUrl | str = "http://localhost:8000"
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    notifications_enabled: bool = False
    whatsapp_cloud_api_url: str | None = None
    whatsapp_access_token: str | None = None
    whatsapp_phone_number_id: str | None = None
    initial_admin_pin: str | None = None
    initial_staff_pin: str | None = None
    google_client_id: str | None = None
    admin_google_email: str | None = None
    vapid_public_key: str | None = None
    vapid_private_key: str | None = None
    vapid_subject: str = "mailto:admin@barbershop.local"

    @field_validator("database_url")
    @classmethod
    def normalize_asyncpg_url(cls, value: str) -> str:
        url = value.strip()
        if url.startswith("postgres://"):
            url = "postgresql+asyncpg://" + url[len("postgres://"):]
        elif url.startswith("postgresql://"):
            url = "postgresql+asyncpg://" + url[len("postgresql://"):]

        parsed = urlparse(url)
        if parsed.query:
            params = []
            for key, val in parse_qsl(parsed.query, keep_blank_values=True):
                if key == "sslmode":
                    params.append(("ssl", val))
                elif key == "channel_binding":
                    continue
                else:
                    params.append((key, val))
            url = urlunparse(parsed._replace(query=urlencode(params)))
        return url

    @model_validator(mode="after")
    def validate_production_secret(self) -> "Settings":
        if self.environment.lower() != "development":
            insecure = {
                "",
                "dev-secret-change-me",
                "replace-with-a-long-random-secret",
            }
            if self.jwt_secret_key.strip() in insecure or len(self.jwt_secret_key.strip()) < 32:
                raise ValueError(
                    "JWT_SECRET_KEY must be set to a random secret of at least 32 characters outside development."
                )
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
