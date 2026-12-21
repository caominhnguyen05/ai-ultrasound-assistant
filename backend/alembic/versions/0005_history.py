"""S5: history search key and the daily utterance counter (D86).

Revision ID: 0005_history
Revises: 0004_exports
Create Date: 2026-12-21
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op
from app.domain.search import search_key

revision: str = "0005_history"
down_revision: str | None = "0004_exports"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "sessions", sa.Column("search_key", sa.Text, nullable=False, server_default=sa.text("''"))
    )
    bind = op.get_bind()
    rows = bind.execute(sa.text("SELECT id, patient_name, patient_code FROM sessions")).all()
    for row in rows:
        bind.execute(
            sa.text("UPDATE sessions SET search_key = :k WHERE id = :i"),
            {"k": search_key(row.patient_name, row.patient_code), "i": row.id},
        )
    op.create_table(
        "usage_counters",
        sa.Column("day", sa.Date, primary_key=True),
        sa.Column("utterance_count", sa.Integer, nullable=False, server_default=sa.text("0")),
    )


def downgrade() -> None:
    op.drop_table("usage_counters")
    op.drop_column("sessions", "search_key")
