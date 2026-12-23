"""Bodies of `/api/me` and `/api/admin/*`. None of them holds patient or session content."""

import uuid
from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, StringConstraints


class MeOut(BaseModel):
    name: str | None
    email: str | None
    is_admin: bool
    can_use_sessions: bool


AccountName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
Email = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True, to_lower=True, max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$"
    ),
]


class AccountCreate(BaseModel):
    name: AccountName
    email: Email


class AccountRename(BaseModel):
    name: AccountName


class AccountOut(BaseModel):
    id: uuid.UUID
    name: str
    email: str
    status: Literal["active", "locked"]
    created_at: datetime
    last_login_at: datetime | None
    session_count: int
    is_self: bool


class AccountPage(BaseModel):
    items: list[AccountOut]
    total: int
    page: int
    limit: int


class AccountCreated(BaseModel):
    account: AccountOut
    email_sent: bool
    already_in_auth0: bool


class ActionOut(BaseModel):
    id: uuid.UUID
    created_at: datetime
    actor_name: str | None
    account_name: str
    account_email: str
    action: Literal["create", "rename", "resend_email", "lock", "unlock"]


class ActionPage(BaseModel):
    items: list[ActionOut]
    total: int
    page: int
    limit: int


class Share(BaseModel):
    failed: int
    total: int


class OverviewOut(BaseModel):
    """The `_30d` numbers and both shares cover the last 30 Vietnam days of existing sessions."""

    active_accounts: int
    locked_accounts: int
    utterances_today: int
    daily_cap: int
    sessions_30d: int
    exports_30d: int
    asr: Share
    extraction: Share
