"""What an admin can do to an account. Each change and its log row are saved together, and no
database transaction stays open while Auth0 is called."""

import uuid
from dataclasses import dataclass
from typing import Literal

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth.directory import AccountDirectory, DirectoryError, DirectoryUser
from app.core.errors import AppError
from app.domain.search import search_key
from app.storage.models import AccountRow, AdminActionRow


@dataclass(frozen=True)
class Created:
    account_id: uuid.UUID
    email_sent: bool
    already_in_auth0: bool


def _account_exists() -> AppError:
    return AppError("account_exists", "Email này đã có tài khoản.", 409)


def _service_error(exc: DirectoryError) -> AppError:
    if exc.kind == "unconfigured":
        return AppError("account_service_unconfigured", "Chưa cấu hình dịch vụ tài khoản.", 503)
    return AppError(
        "account_service_failed", "Không kết nối được dịch vụ tài khoản. Vui lòng thử lại.", 502
    )


def _log(db: Session, actor_sub: str, account_id: uuid.UUID, action: str) -> None:
    db.add(AdminActionRow(actor_sub=actor_sub, account_id=account_id, action=action))


def _load(db: Session, account_id: uuid.UUID) -> AccountRow:
    row = db.get(AccountRow, account_id, with_for_update=True, populate_existing=True)
    if row is None:
        raise AppError("account_not_found", "Không tìm thấy tài khoản.", 404)
    return row


def create_account(
    db: Session, directory: AccountDirectory, actor_sub: str, name: str, email: str
) -> Created:
    with db.begin():
        if db.scalar(select(AccountRow.id).where(AccountRow.email == email)):
            raise _account_exists()
    try:
        user, already_in_auth0 = _auth0_user(directory, name, email)
    except DirectoryError as exc:
        raise _service_error(exc) from None
    row = AccountRow(auth0_sub=user.sub, email=email, name=name, search_key=search_key(name, email))
    try:
        with db.begin():
            db.add(row)
            db.flush()
            _log(db, actor_sub, row.id, "create")
    except IntegrityError:  # another admin saved the same account in the meantime
        raise _account_exists() from None
    email_sent = False
    if not already_in_auth0:
        try:
            directory.send_password_email(email)
            email_sent = True
        except DirectoryError:
            pass  # the account is saved; the admin is told and can send the email again
    return Created(row.id, email_sent, already_in_auth0)


def _auth0_user(directory: AccountDirectory, name: str, email: str) -> tuple[DirectoryUser, bool]:
    """A new Auth0 user, or the one that already has this email (made in the Auth0 dashboard, or
    left by a create that stopped halfway)."""
    try:
        return directory.create_user(email, name), False
    except DirectoryError as exc:
        if exc.kind == "invalid":
            raise AppError(
                "email_refused", "Auth0 không chấp nhận email này. Vui lòng kiểm tra lại.", 422
            ) from None
        if exc.kind != "exists":
            raise
    user = directory.find_by_email(email)
    if user is None:
        raise DirectoryError("failed")
    if user.blocked:
        raise AppError(
            "auth0_user_blocked",
            "Email này đang bị chặn trên Auth0. Hãy bỏ chặn trên Auth0 trước.",
            409,
        )
    directory.rename(user.sub, name)
    return user, True


def rename_account(
    db: Session, directory: AccountDirectory, actor_sub: str, account_id: uuid.UUID, name: str
) -> None:
    with db.begin():
        sub = _load(db, account_id).auth0_sub
    try:
        directory.rename(sub, name)
    except DirectoryError as exc:
        raise _service_error(exc) from None
    with db.begin():
        row = _load(db, account_id)
        row.name, row.search_key = name, search_key(name, row.email)
        _log(db, actor_sub, account_id, "rename")


def resend_password_email(
    db: Session, directory: AccountDirectory, actor_sub: str, account_id: uuid.UUID
) -> None:
    with db.begin():
        email = _load(db, account_id).email
    try:
        directory.send_password_email(email)
    except DirectoryError as exc:
        raise _service_error(exc) from None
    with db.begin():
        _log(db, actor_sub, account_id, "resend_email")


def set_status(
    db: Session, actor_sub: str, account_id: uuid.UUID, status: Literal["active", "locked"]
) -> None:
    """Only the app's own state changes, so it cannot disagree with Auth0."""
    with db.begin():
        row = _load(db, account_id)
        if status == "locked" and row.auth0_sub == actor_sub:
            raise AppError("cannot_lock_self", "Bạn không thể tự khóa tài khoản của mình.", 409)
        if row.status != status:
            row.status = status
            _log(db, actor_sub, account_id, "lock" if status == "locked" else "unlock")
