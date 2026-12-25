"""sync P0 and P1 schema additions (auth, multi-service, shop controls)

Revision ID: 0009_p0_p1_schema_sync
Revises: 0008_add_service_image_category
Create Date: 2026-12-25 00:00:00.000000
"""

from collections.abc import Sequence

from alembic import op


revision: str = "0009_p0_p1_schema_sync"
down_revision: str | None = "0008_add_service_image_category"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        """
        ALTER TABLE IF EXISTS shop_settings
        ADD COLUMN IF NOT EXISTS shop_opened_at TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS shop_closed_at TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS planned_close_at TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS buffer_minutes INTEGER NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS pending_expiry_minutes INTEGER NOT NULL DEFAULT 10
        """
    )
    op.execute(
        """
        ALTER TABLE IF EXISTS users
        ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS email VARCHAR(255),
        ADD COLUMN IF NOT EXISTS google_sub VARCHAR(128),
        ADD COLUMN IF NOT EXISTS pin_invite_token_hash VARCHAR(64),
        ADD COLUMN IF NOT EXISTS pin_invite_expires_at TIMESTAMPTZ
        """
    )
    op.execute(
        "CREATE UNIQUE INDEX IF NOT EXISTS ix_users_email ON users (email) WHERE email IS NOT NULL"
    )
    op.execute(
        "CREATE UNIQUE INDEX IF NOT EXISTS ix_users_google_sub ON users (google_sub) WHERE google_sub IS NOT NULL"
    )
    op.execute(
        """
        ALTER TABLE IF EXISTS appointments
        ADD COLUMN IF NOT EXISTS cancel_token_hash VARCHAR(64)
        """
    )
    op.execute(
        """
        CREATE TABLE IF NOT EXISTS appointment_services (
            appointment_id UUID NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
            service_id UUID NOT NULL REFERENCES services(id) ON DELETE CASCADE,
            PRIMARY KEY (appointment_id, service_id)
        )
        """
    )


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS appointment_services")
    op.execute("ALTER TABLE IF EXISTS appointments DROP COLUMN IF EXISTS cancel_token_hash")
    op.execute("DROP INDEX IF EXISTS ix_users_google_sub")
    op.execute("DROP INDEX IF EXISTS ix_users_email")
    op.execute(
        """
        ALTER TABLE IF EXISTS users
        DROP COLUMN IF EXISTS pin_invite_expires_at,
        DROP COLUMN IF EXISTS pin_invite_token_hash,
        DROP COLUMN IF EXISTS google_sub,
        DROP COLUMN IF EXISTS email,
        DROP COLUMN IF EXISTS token_version
        """
    )
    op.execute(
        """
        ALTER TABLE IF EXISTS shop_settings
        DROP COLUMN IF EXISTS pending_expiry_minutes,
        DROP COLUMN IF EXISTS buffer_minutes,
        DROP COLUMN IF EXISTS planned_close_at,
        DROP COLUMN IF EXISTS shop_closed_at,
        DROP COLUMN IF EXISTS shop_opened_at
        """
    )
