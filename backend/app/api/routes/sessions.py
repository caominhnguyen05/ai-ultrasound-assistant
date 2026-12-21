import uuid
from typing import Annotated

from fastapi import APIRouter, Query, Response

from app.api.deps import AudioStoreDep, Db, Owner, RegistryDep
from app.api.schemas import NewSessionRequest, SessionDetail, SessionPage
from app.core.errors import AppError
from app.domain.report import SectionI
from app.services.session_delete import delete_session
from app.storage import repositories as repo

router = APIRouter()


@router.post("/sessions", status_code=201, response_model=SessionDetail)
def create_session(
    body: NewSessionRequest, db: Db, registry: RegistryDep, owner: Owner
) -> SessionDetail:
    if not body.synthetic_confirmed:
        raise AppError("synthetic_not_confirmed", "Cần xác nhận chỉ sử dụng dữ liệu giả lập.", 422)
    section_i = SectionI(**body.model_dump(exclude={"synthetic_confirmed"}))
    session_id = repo.create_session(db, section_i, registry, owner_sub=owner)
    return repo.load_detail(db, session_id, owner_sub=owner)


@router.get("/sessions", response_model=SessionPage)
def list_sessions(
    db: Db,
    owner: Owner,
    q: Annotated[str | None, Query(max_length=200)] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
) -> SessionPage:
    return repo.list_sessions(db, q, page, limit, owner_sub=owner)


@router.get("/sessions/{session_id}", response_model=SessionDetail)
def get_session(session_id: uuid.UUID, db: Db, owner: Owner) -> SessionDetail:
    return repo.load_detail(db, session_id, owner_sub=owner)


@router.delete("/sessions/{session_id}", status_code=204)
def delete_session_route(
    session_id: uuid.UUID, db: Db, store: AudioStoreDep, owner: Owner
) -> Response:
    with db.begin():
        delete_session(db, store, session_id, owner_sub=owner)
    return Response(status_code=204)
