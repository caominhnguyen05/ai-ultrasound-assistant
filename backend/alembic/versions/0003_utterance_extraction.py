"""S2a: per-utterance extraction state on utterances.

Revision ID: 0003_utterance_extraction
Revises: 0002_s1_core
Create Date: 2026-12-20
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql as pg

from alembic import op

revision: str = "0003_utterance_extraction"
down_revision: str | None = "0002_s1_core"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "utterances",
        sa.Column("extract_status", sa.Text, nullable=False, server_default=sa.text("'pending'")),
    )
    op.add_column("utterances", sa.Column("extract_result", pg.JSONB, nullable=True))


def downgrade() -> None:
    op.drop_column("utterances", "extract_result")
    op.drop_column("utterances", "extract_status")
