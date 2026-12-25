"""require google sign-in for booking and allow multiple pending requests per slot

Revision ID: 0010_google_and_pending_queue
Revises: 0009_p0_p1_schema_sync
Create Date: 2026-12-25 00:00:00.000000
"""

from collections.abc import Sequence

from alembic import op


revision: str = "0010_google_and_pending_queue"
down_revision: str | None = "0009_p0_p1_schema_sync"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        """
        ALTER TABLE IF EXISTS shop_settings
        ADD COLUMN IF NOT EXISTS require_google_for_booking BOOLEAN NOT NULL DEFAULT TRUE
        """
    )
    # Allow multiple PENDING requests on the same slot (queue style);
    # only CONFIRMED and COMPLETED appointments exclude overlaps atomically.
    op.execute("CREATE EXTENSION IF NOT EXISTS btree_gist")
    op.execute(
        "ALTER TABLE IF EXISTS appointments DROP CONSTRAINT IF EXISTS no_overlapping_staff_appointments"
    )
    op.execute(
        """
        ALTER TABLE IF EXISTS appointments
        ADD CONSTRAINT no_overlapping_staff_appointments
        EXCLUDE USING gist (
            staff_id WITH =,
            tstzrange(start_time, end_time, '[)') WITH &&
        )
        WHERE (status IN ('CONFIRMED', 'COMPLETED'))
        """
    )


def downgrade() -> None:
    op.execute(
        "ALTER TABLE IF EXISTS appointments DROP CONSTRAINT IF EXISTS no_overlapping_staff_appointments"
    )
    op.execute(
        """
        ALTER TABLE IF EXISTS appointments
        ADD CONSTRAINT no_overlapping_staff_appointments
        EXCLUDE USING gist (
            staff_id WITH =,
            tstzrange(start_time, end_time, '[)') WITH &&
        )
        WHERE (status IN ('PENDING', 'CONFIRMED', 'COMPLETED'))
        """
    )
    op.execute(
        "ALTER TABLE IF EXISTS shop_settings DROP COLUMN IF EXISTS require_google_for_booking"
    )
