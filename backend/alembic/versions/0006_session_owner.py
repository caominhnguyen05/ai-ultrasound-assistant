"""D90: the session owner (Auth0 `sub`). Existing rows stay without an owner, so nobody sees them
until `scripts.assign_session_owner` assigns them.

Revision ID: 0006_session_owner
Revises: 0005_history
Create Date: 2026-12-21
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0006_session_owner"
down_revision: str | None = "0005_history"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("sessions", sa.Column("owner_sub", sa.Text, nullable=True))
    op.create_index(
        "ix_sessions_owner_created",
        "sessions",
        ["owner_sub", sa.text("created_at DESC"), sa.text("id DESC")],
    )


def downgrade() -> None:
    op.drop_index("ix_sessions_owner_created", table_name="sessions")
    op.drop_column("sessions", "owner_sub")
