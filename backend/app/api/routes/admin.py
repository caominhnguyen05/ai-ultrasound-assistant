import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response

from app.api.admin_schemas import (
    AccountCreate,
    AccountCreated,
    AccountOut,
    AccountPage,
    AccountRename,
    ActionPage,
    OverviewOut,
)
from app.api.deps import Db, DirectoryDep, Owner, SettingsDep, require_admin
from app.services import accounts as service
from app.storage import admin_queries as queries

router = APIRouter(prefix="/admin", dependencies=[Depends(require_admin)])

Page = Annotated[int, Query(ge=1)]
Limit = Annotated[int, Query(ge=1, le=100)]


@router.get("/accounts", response_model=AccountPage)
def list_accounts(
    db: Db,
    caller: Owner,
    q: Annotated[str | None, Query(max_length=200)] = None,
    page: Page = 1,
    limit: Limit = 20,
) -> AccountPage:
    return queries.list_accounts(db, q, page, limit, caller)


@router.post("/accounts", status_code=201, response_model=AccountCreated)
def create_account(
    body: AccountCreate, db: Db, directory: DirectoryDep, caller: Owner
) -> AccountCreated:
    created = service.create_account(db, directory, caller, body.name, body.email)
    return AccountCreated(
        account=queries.get_account(db, created.account_id, caller),
        email_sent=created.email_sent,
        already_in_auth0=created.already_in_auth0,
    )


@router.patch("/accounts/{account_id}", response_model=AccountOut)
def rename_account(
    account_id: uuid.UUID, body: AccountRename, db: Db, directory: DirectoryDep, caller: Owner
) -> AccountOut:
    service.rename_account(db, directory, caller, account_id, body.name)
    return queries.get_account(db, account_id, caller)


@router.post("/accounts/{account_id}/lock", response_model=AccountOut)
def lock_account(account_id: uuid.UUID, db: Db, caller: Owner) -> AccountOut:
    service.set_status(db, caller, account_id, "locked")
    return queries.get_account(db, account_id, caller)


@router.post("/accounts/{account_id}/unlock", response_model=AccountOut)
def unlock_account(account_id: uuid.UUID, db: Db, caller: Owner) -> AccountOut:
    service.set_status(db, caller, account_id, "active")
    return queries.get_account(db, account_id, caller)


@router.post("/accounts/{account_id}/resend-email", status_code=204)
def resend_email(account_id: uuid.UUID, db: Db, directory: DirectoryDep, caller: Owner) -> Response:
    service.resend_password_email(db, directory, caller, account_id)
    return Response(status_code=204)


@router.get("/actions", response_model=ActionPage)
def list_actions(db: Db, page: Page = 1, limit: Limit = 20) -> ActionPage:
    return queries.list_actions(db, page, limit)


@router.get("/overview", response_model=OverviewOut)
def overview(db: Db, settings: SettingsDep, caller: Owner) -> OverviewOut:
    return queries.overview(db, settings.daily_utterance_cap, caller)
