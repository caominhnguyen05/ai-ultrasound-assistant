"""Accounts that may use the app, and the log of what admins did to them. The app refuses every
Auth0 user without a row here, so run `scripts.import_auth0_users` before deploying it.

Revision ID: 0007_accounts
Revises: 0006_session_owner
Create Date: 2026-12-23
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0007_accounts"
down_revision: str | None = "0006_session_owner"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "accounts",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("auth0_sub", sa.Text, nullable=False),
        sa.Column("email", sa.Text, nullable=False),
        sa.Column("name", sa.Text, nullable=False),
        sa.Column("search_key", sa.Text, nullable=False),
        sa.Column("status", sa.Text, nullable=False, server_default="active"),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.Column("last_login_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("auth0_sub", name="uq_accounts_auth0_sub"),
        sa.UniqueConstraint("email", name="uq_accounts_email"),
        sa.CheckConstraint("status IN ('active', 'locked')", name="ck_accounts_status"),
    )
    op.create_table(
        "admin_actions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.Column("actor_sub", sa.Text, nullable=False),
        sa.Column(
            "account_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("accounts.id"),
            nullable=False,
        ),
        sa.Column("action", sa.Text, nullable=False),
        sa.CheckConstraint(
            "action IN ('create', 'rename', 'resend_email', 'lock', 'unlock')",
            name="ck_admin_actions_action",
        ),
    )
    op.create_index(
        "ix_admin_actions_created",
        "admin_actions",
        [sa.text("created_at DESC"), sa.text("id DESC")],
    )


def downgrade() -> None:
    op.drop_table("admin_actions")
    op.drop_table("accounts")
