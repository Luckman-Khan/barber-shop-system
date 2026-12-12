"""add shop_settings table

Revision ID: 0006_add_shop_settings
Revises: 0005_add_staff_photo_url
Create Date: 2026-12-11 00:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql


revision: str = "0006_add_shop_settings"
down_revision: str | None = "0005_add_staff_photo_url"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "shop_settings",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("shop_name", sa.String(length=160), nullable=False, server_default="Blade & Chair"),
        sa.Column("open_time", sa.String(length=8), nullable=False, server_default="09:00"),
        sa.Column("close_time", sa.String(length=8), nullable=False, server_default="19:00"),
        sa.Column("closed_days", postgresql.ARRAY(sa.Integer()), nullable=False, server_default="{0}"),
        sa.Column("lunch_enabled", sa.Boolean(), nullable=False, server_default="true"),
        sa.Column("lunch_start", sa.String(length=8), nullable=False, server_default="13:00"),
        sa.Column("lunch_end", sa.String(length=8), nullable=False, server_default="13:30"),
        sa.Column("slot_duration_minutes", sa.Integer(), nullable=False, server_default="30"),
        sa.PrimaryKeyConstraint("id"),
    )


def downgrade() -> None:
    op.drop_table("shop_settings")
