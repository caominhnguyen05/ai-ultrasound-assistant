import uuid

from fastapi import APIRouter

from app.api.deps import AudioStoreDep, Db, RegistryDep
from app.api.schemas import FinalizeRequest, FinalizeResponse
from app.services.finalize import export_out, finalize
from app.storage.repositories import report_out

router = APIRouter()


@router.post("/sessions/{session_id}/finalize")
def finalize_report(
    session_id: uuid.UUID,
    request: FinalizeRequest,
    db: Db,
    store: AudioStoreDep,
    registry: RegistryDep,
) -> FinalizeResponse:
    with db.begin():
        export, report = finalize(db, store, registry, session_id, request)
        return FinalizeResponse(export=export_out(export), report=report_out(report))
