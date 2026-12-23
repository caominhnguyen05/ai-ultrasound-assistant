"""Who may use the app. Auth0 says who the caller is; the `accounts` table says whether they may
come in, and it is read on every request so that a lock works at once."""

from datetime import UTC, datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from app.core.errors import AppError
from app.storage.models import AccountRow

ADMIN_PERMISSION = "manage:accounts"


def is_admin(claims: dict[str, Any]) -> bool:
    """The role is given in Auth0 and arrives as a permission in the access token."""
    permissions = claims.get("permissions")
    return isinstance(permissions, list) and ADMIN_PERMISSION in permissions


class AccountGate:
    """Uses its own short session: a query on the request's session would start a transaction
    there, and the routes that call `db.begin()` would then fail."""

    def __init__(self, session_factory: sessionmaker[Session]) -> None:
        self._factory = session_factory

    def check(self, claims: dict[str, Any]) -> None:
        with self._factory() as db:
            account = db.scalar(select(AccountRow).where(AccountRow.auth0_sub == claims["sub"]))
            if account is None:
                raise AppError(
                    "account_not_registered",
                    "Tài khoản chưa được cấp quyền sử dụng. Vui lòng liên hệ quản trị viên.",
                    403,
                )
            if account.status != "active":
                raise AppError(
                    "account_locked",
                    "Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.",
                    403,
                )
            signed_in = _issued_at(claims)
            if signed_in and (account.last_login_at is None or signed_in > account.last_login_at):
                account.last_login_at = signed_in
                db.commit()


def _issued_at(claims: dict[str, Any]) -> datetime | None:
    """The sign-in time: without refresh tokens (D89) each sign-in issues one access token."""
    iat = claims.get("iat")
    return datetime.fromtimestamp(iat, UTC) if isinstance(iat, int | float) else None
