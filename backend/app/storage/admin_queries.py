"""Read-only queries for the admin pages. They count sessions but never read what is in them."""

import uuid

from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session, aliased

from app.api.admin_schemas import AccountOut, AccountPage, ActionOut, ActionPage
from app.domain.search import search_term
from app.storage.models import AccountRow, AdminActionRow, SessionRow
from app.storage.repositories import escape_like


def _accounts() -> Select:
    sessions = (
        select(func.count())
        .where(SessionRow.owner_sub == AccountRow.auth0_sub, SessionRow.deleted_at.is_(None))
        .scalar_subquery()
    )
    return select(AccountRow, sessions)


def _account_out(row: AccountRow, session_count: int, caller_sub: str) -> AccountOut:
    return AccountOut(
        id=row.id,
        name=row.name,
        email=row.email,
        status=row.status,  # type: ignore[arg-type]
        created_at=row.created_at,
        last_login_at=row.last_login_at,
        session_count=session_count,
        is_self=row.auth0_sub == caller_sub,
    )


def _offset(page: int, limit: int) -> int:
    return min((page - 1) * limit, 2**63 - 1)  # PostgreSQL takes a signed bigint


def get_account(db: Session, account_id: uuid.UUID, caller_sub: str) -> AccountOut:
    row, count = db.execute(_accounts().where(AccountRow.id == account_id)).one()
    return _account_out(row, count, caller_sub)


def list_accounts(
    db: Session, q: str | None, page: int, limit: int, caller_sub: str
) -> AccountPage:
    term = search_term(q or "")
    pattern = f"%{escape_like(term)}%"
    matches = AccountRow.search_key.like(pattern, escape="\\")
    rows = db.execute(
        _accounts()
        .where(matches)
        .order_by(AccountRow.search_key, AccountRow.id)
        .offset(_offset(page, limit))
        .limit(limit)
    ).all()
    total = db.scalar(select(func.count()).select_from(AccountRow).where(matches)) or 0
    items = [_account_out(row, count, caller_sub) for row, count in rows]
    return AccountPage(items=items, total=total, page=page, limit=limit)


def list_actions(db: Session, page: int, limit: int) -> ActionPage:
    actor = aliased(AccountRow)
    rows = db.execute(
        select(AdminActionRow, AccountRow, actor.name)
        .join(AccountRow, AccountRow.id == AdminActionRow.account_id)
        .outerjoin(actor, actor.auth0_sub == AdminActionRow.actor_sub)
        .order_by(AdminActionRow.created_at.desc(), AdminActionRow.id.desc())
        .offset(_offset(page, limit))
        .limit(limit)
    ).all()
    total = db.scalar(select(func.count()).select_from(AdminActionRow)) or 0
    items = [
        ActionOut(
            id=action.id,
            created_at=action.created_at,
            actor_name=actor_name,
            account_name=account.name,
            account_email=account.email,
            action=action.action,
        )
        for action, account, actor_name in rows
    ]
    return ActionPage(items=items, total=total, page=page, limit=limit)
