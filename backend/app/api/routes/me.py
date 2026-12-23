from typing import Annotated, Any

from fastapi import APIRouter, Depends
from sqlalchemy import select

from app.api.admin_schemas import MeOut
from app.api.deps import Db, can_use_sessions, current_user, get_verifier
from app.auth.gate import is_admin
from app.auth.verifier import TokenVerifier
from app.storage.models import AccountRow

router = APIRouter()


@router.get("/me", response_model=MeOut)
def me(
    db: Db,
    claims: Annotated[dict[str, Any], Depends(current_user)],
    verifier: Annotated[TokenVerifier, Depends(get_verifier)],
) -> MeOut:
    account = db.scalar(select(AccountRow).where(AccountRow.auth0_sub == claims["sub"]))
    return MeOut(
        name=account.name if account else None,
        email=account.email if account else None,
        is_admin=is_admin(claims),
        can_use_sessions=can_use_sessions(claims, verifier),
    )
