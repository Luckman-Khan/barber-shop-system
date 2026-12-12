"""add image_url and category to services

Revision ID: 0008_add_service_image_category
Revises: 0007_add_staff_checkin
Create Date: 2026-12-11 00:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op


revision: str = "0008_add_service_image_category"
down_revision: str | None = "0007_add_staff_checkin"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("services", sa.Column("image_url", sa.Text(), nullable=True))
    op.add_column("services", sa.Column("category", sa.String(length=80), nullable=True))


def downgrade() -> None:
    op.drop_column("services", "category")
    op.drop_column("services", "image_url")
