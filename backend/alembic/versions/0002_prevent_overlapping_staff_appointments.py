"""prevent overlapping appointments for the same staff member

Revision ID: 0002_no_staff_overlap
Revises: 0001_initial
Create Date: 2026-11-18 00:00:00.000000
"""

from collections.abc import Sequence

from alembic import op


revision: str = "0002_no_staff_overlap"
down_revision: str | None = "0001_initial"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # btree_gist supplies GiST equality support for UUID staff IDs. The range
    # operator then lets PostgreSQL reject overlapping time intervals atomically.
    op.execute("CREATE EXTENSION IF NOT EXISTS btree_gist")
    op.execute(
        """
        ALTER TABLE appointments
        ADD CONSTRAINT no_overlapping_staff_appointments
        EXCLUDE USING gist (
            staff_id WITH =,
            tstzrange(start_time, end_time, '[)') WITH &&
        )
        WHERE (status IN ('PENDING', 'CONFIRMED', 'COMPLETED'))
        """
    )


def downgrade() -> None:
    op.execute(
        "ALTER TABLE appointments DROP CONSTRAINT IF EXISTS no_overlapping_staff_appointments"
    )
