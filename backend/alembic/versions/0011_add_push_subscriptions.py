"""add push_subscriptions table for web push notifications

Revision ID: 0011_add_push_subscriptions
Revises: 0010_google_and_pending_queue
Create Date: 2026-12-26 00:00:00.000000
"""

from collections.abc import Sequence

from alembic import op


revision: str = "0011_add_push_subscriptions"
down_revision: str | None = "0010_google_and_pending_queue"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        """
        CREATE TABLE IF NOT EXISTS push_subscriptions (
            id UUID PRIMARY KEY,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            user_id UUID REFERENCES users(id) ON DELETE CASCADE,
            staff_id UUID REFERENCES staff_profiles(id) ON DELETE CASCADE,
            phone_number VARCHAR(32),
            role VARCHAR(20) NOT NULL DEFAULT 'CUSTOMER',
            endpoint TEXT NOT NULL UNIQUE,
            p256dh TEXT NOT NULL,
            auth TEXT NOT NULL
        )
        """
    )
    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_push_subscriptions_user_id ON push_subscriptions (user_id)"
    )
    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_push_subscriptions_staff_id ON push_subscriptions (staff_id)"
    )
    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_push_subscriptions_phone_number ON push_subscriptions (phone_number)"
    )


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS push_subscriptions")
