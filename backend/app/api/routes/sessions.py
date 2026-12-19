import uuid

from fastapi import APIRouter

from app.api.deps import Db, RegistryDep
from app.api.schemas import NewSessionRequest, SessionDetail, SessionSummary
from app.core.errors import AppError
from app.domain.report import SectionI
from app.storage import repositories as repo

router = APIRouter()


@router.post("/sessions", status_code=201, response_model=SessionDetail)
def create_session(body: NewSessionRequest, db: Db, registry: RegistryDep) -> SessionDetail:
    if not body.synthetic_confirmed:
        raise AppError("synthetic_not_confirmed", "Cần xác nhận chỉ sử dụng dữ liệu giả lập.", 422)
    section_i = SectionI(**body.model_dump(exclude={"synthetic_confirmed"}))
    session_id = repo.create_session(db, section_i, registry)
    return repo.load_detail(db, session_id)


@router.get("/sessions", response_model=list[SessionSummary])
def list_sessions(db: Db) -> list[SessionSummary]:
    return repo.list_sessions(db)


@router.get("/sessions/{session_id}", response_model=SessionDetail)
def get_session(session_id: uuid.UUID, db: Db) -> SessionDetail:
    return repo.load_detail(db, session_id)
