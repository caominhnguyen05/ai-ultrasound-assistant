"""Read-only queries for the admin pages. They count sessions but never read what is in them."""

import uuid
from datetime import datetime, time, timedelta

from sqlalchemy import ColumnElement, Select, and_, func, select
from sqlalchemy.orm import Session, aliased

from app.api.admin_schemas import AccountOut, AccountPage, ActionOut, ActionPage, OverviewOut, Share
from app.domain.search import search_term
from app.storage.db import Base
from app.storage.models import (
    AccountRow,
    AdminActionRow,
    ExportRow,
    ExtractionRunRow,
    SessionRow,
    UsageCounterRow,
    UtteranceRow,
)
from app.storage.repositories import VN_TZ, escape_like, today_vn


def _others(caller_sub: str) -> ColumnElement[bool]:
    """Every account but the caller's own, which is on the table only so that they may come in."""
    return AccountRow.auth0_sub != caller_sub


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
    matches = and_(AccountRow.search_key.like(pattern, escape="\\"), _others(caller_sub))
    rows = db.execute(
        _accounts()
        .where(matches)
        # Latest sign-in first; accounts never signed in come last, by name.
        .order_by(
            AccountRow.last_login_at.desc().nulls_last(), AccountRow.search_key, AccountRow.id
        )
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


def overview(db: Session, daily_cap: int, caller_sub: str) -> OverviewOut:
    today = today_vn()
    start = datetime.combine(today - timedelta(days=29), time.min, VN_TZ)

    def count(model: type[Base], *where: ColumnElement[bool]) -> int:
        return db.scalar(select(func.count()).select_from(model).where(*where)) or 0

    def recent(model: type[Base], *where: ColumnElement[bool]) -> int:
        return count(model, model.created_at >= start, *where)

    return OverviewOut(
        active_accounts=count(AccountRow, AccountRow.status == "active", _others(caller_sub)),
        locked_accounts=count(AccountRow, AccountRow.status == "locked", _others(caller_sub)),
        utterances_today=db.scalar(
            select(UsageCounterRow.utterance_count).where(UsageCounterRow.day == today)
        )
        or 0,
        daily_cap=daily_cap,
        sessions_30d=recent(SessionRow, SessionRow.deleted_at.is_(None)),
        exports_30d=recent(ExportRow),
        asr=Share(
            failed=recent(UtteranceRow, UtteranceRow.asr_status == "failed"),
            total=recent(UtteranceRow, UtteranceRow.asr_status.in_(["done", "failed"])),
        ),
        extraction=Share(
            failed=recent(
                ExtractionRunRow,
                ExtractionRunRow.outcome.in_(["failed_provider", "failed_schema"]),
            ),
            total=recent(ExtractionRunRow),
        ),
    )
