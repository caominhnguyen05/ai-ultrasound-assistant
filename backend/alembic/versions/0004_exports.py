"""S4: exports with a full report snapshot.

Revision ID: 0004_exports
Revises: 0003_utterance_extraction
Create Date: 2026-12-21
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql as pg

from alembic import op

revision: str = "0004_exports"
down_revision: str | None = "0003_utterance_extraction"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "exports",
        sa.Column("id", pg.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "session_id",
            pg.UUID(as_uuid=True),
            sa.ForeignKey("sessions.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("version", sa.Integer, nullable=False),
        sa.Column("snapshot", pg.JSONB, nullable=False),
        sa.Column("file_key", sa.Text, nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    )
    op.create_index("ix_exports_session_id", "exports", ["session_id"])


def downgrade() -> None:
    op.drop_index("ix_exports_session_id", table_name="exports")
    op.drop_table("exports")
