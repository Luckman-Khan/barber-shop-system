"""add photo_url to staff_profiles

Revision ID: 0005_add_staff_photo_url
Revises: 0004_staff_pin_auth
Create Date: 2026-12-09 00:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op


revision: str = "0005_add_staff_photo_url"
down_revision: str | None = "0004_staff_pin_auth"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("staff_profiles", sa.Column("photo_url", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("staff_profiles", "photo_url")
