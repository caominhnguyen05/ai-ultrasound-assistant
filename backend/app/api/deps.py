from collections.abc import Iterator
from typing import Annotated, Any

from fastapi import Depends, Request
from sqlalchemy.orm import Session, sessionmaker

from app.ai.asr.base import ASRProvider
from app.ai.extract.base import Extractor
from app.auth.directory import AccountDirectory
from app.auth.gate import ADMIN_PERMISSION, is_admin
from app.auth.verifier import LOCAL_DEV_SUB, TokenError, TokenVerifier
from app.core.config import Settings
from app.core.errors import AppError
from app.domain.fields import Registry
from app.storage.audio_store import AudioStore


def get_db(request: Request) -> Iterator[Session]:
    with request.app.state.session_factory() as db:
        yield db


def get_registry(request: Request) -> Registry:
    return request.app.state.registry


Db = Annotated[Session, Depends(get_db)]
RegistryDep = Annotated[Registry, Depends(get_registry)]


def get_asr(request: Request) -> ASRProvider:
    return request.app.state.asr


def get_audio_store(request: Request) -> AudioStore:
    return request.app.state.audio_store


def get_app_settings(request: Request) -> Settings:
    return request.app.state.settings


AsrDep = Annotated[ASRProvider, Depends(get_asr)]
AudioStoreDep = Annotated[AudioStore, Depends(get_audio_store)]
SettingsDep = Annotated[Settings, Depends(get_app_settings)]


def get_extractor(request: Request) -> Extractor:
    return request.app.state.extractor


def get_session_factory(request: Request) -> sessionmaker[Session]:
    return request.app.state.session_factory


ExtractorDep = Annotated[Extractor, Depends(get_extractor)]
FactoryDep = Annotated[sessionmaker[Session], Depends(get_session_factory)]


def get_directory(request: Request) -> AccountDirectory:
    return request.app.state.directory


DirectoryDep = Annotated[AccountDirectory, Depends(get_directory)]


def get_verifier(request: Request) -> TokenVerifier:
    return request.app.state.verifier


def current_user(
    request: Request, verifier: Annotated[TokenVerifier, Depends(get_verifier)]
) -> dict[str, Any]:
    """Requires `Authorization: Bearer <valid access token>` (D88) whose `sub` is a non-empty
    string (D90: the session owner) with an active account. Returns the claims; nothing about the
    user is logged. Without login, every request is `local|dev`, who is also an admin."""
    if not verifier.requires_token:
        return {"sub": LOCAL_DEV_SUB, "permissions": [ADMIN_PERMISSION]}
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    token = token.strip()
    if scheme.lower() != "bearer" or not token:
        raise _unauthenticated()
    try:
        claims = verifier.verify(token)
    except TokenError:
        raise _unauthenticated() from None
    sub = claims.get("sub")
    if not isinstance(sub, str) or not sub.strip():
        raise _unauthenticated()
    request.app.state.account_gate.check(claims)
    return claims


def current_owner(claims: Annotated[dict[str, Any], Depends(current_user)]) -> str:
    """The Auth0 `sub` that owns the caller's sessions (D90). `current_user` already checked it;
    FastAPI caches that dependency per request, so the token is verified once."""
    return claims["sub"]


Owner = Annotated[str, Depends(current_owner)]


def require_admin(claims: Annotated[dict[str, Any], Depends(current_user)]) -> None:
    if not is_admin(claims):
        raise AppError("admin_required", "Bạn không có quyền quản trị.", 403)


def can_use_sessions(claims: dict[str, Any], verifier: TokenVerifier) -> bool:
    """Admins manage accounts and do no exams (D109). Without login the one local user does both,
    or development and the end-to-end tests could not reach the session pages."""
    return not (verifier.requires_token and is_admin(claims))


def require_doctor(
    claims: Annotated[dict[str, Any], Depends(current_user)],
    verifier: Annotated[TokenVerifier, Depends(get_verifier)],
) -> None:
    if not can_use_sessions(claims, verifier):
        raise AppError(
            "admin_no_sessions", "Tài khoản quản trị không dùng chức năng phiên khám.", 403
        )


def _unauthenticated() -> AppError:
    return AppError("unauthenticated", "Cần đăng nhập.", 401, {"WWW-Authenticate": "Bearer"})
