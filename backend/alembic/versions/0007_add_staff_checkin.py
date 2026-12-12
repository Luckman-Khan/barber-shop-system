"""add checked_in_date and checked_out_date to staff_profiles

Revision ID: 0007_add_staff_checkin
Revises: 0006_add_shop_settings
Create Date: 2026-12-11 00:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op


revision: str = "0007_add_staff_checkin"
down_revision: str | None = "0006_add_shop_settings"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("staff_profiles", sa.Column("checked_in_date", sa.Date(), nullable=True))
    op.add_column("staff_profiles", sa.Column("checked_out_date", sa.Date(), nullable=True))


def downgrade() -> None:
    op.drop_column("staff_profiles", "checked_out_date")
    op.drop_column("staff_profiles", "checked_in_date")
