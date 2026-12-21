import uuid

from fastapi import APIRouter, Response
from fastapi.responses import FileResponse, RedirectResponse
from sqlalchemy import select

from app.api.deps import AudioStoreDep, Db, Owner, RegistryDep
from app.api.schemas import FinalizeRequest, FinalizeResponse
from app.core.errors import AppError
from app.services.finalize import DOCX_MIME, finalize
from app.storage.models import ExportRow
from app.storage.repositories import export_out, get_session_row, report_out

router = APIRouter()


def export_not_found() -> AppError:
    return AppError("export_not_found", "Không tìm thấy bản xuất.", 404)


@router.post("/sessions/{session_id}/finalize")
def finalize_report(
    session_id: uuid.UUID,
    request: FinalizeRequest,
    db: Db,
    store: AudioStoreDep,
    registry: RegistryDep,
    owner: Owner,
) -> FinalizeResponse:
    with db.begin():
        export, report = finalize(db, store, registry, session_id, request, owner_sub=owner)
        return FinalizeResponse(export=export_out(export), report=report_out(report))


@router.get(
    "/sessions/{session_id}/exports/{export_id}",
    response_class=Response,
    responses={
        200: {"description": "DOCX from local storage"},
        307: {"description": "S3 URL"},
    },
)
def download_export(
    session_id: uuid.UUID, export_id: uuid.UUID, db: Db, store: AudioStoreDep, owner: Owner
) -> Response:
    get_session_row(db, session_id, owner_sub=owner)
    row = db.scalar(
        select(ExportRow).where(ExportRow.session_id == session_id, ExportRow.id == export_id)
    )
    if row is None:
        raise export_not_found()
    filename = export_out(row).filename
    try:
        source = store.download(row.file_key, filename)
    except FileNotFoundError:
        raise export_not_found() from None
    headers = {"Cache-Control": "private, no-store"}
    if isinstance(source, str):
        return RedirectResponse(source, headers=headers)
    return FileResponse(source, media_type=DOCX_MIME, filename=filename, headers=headers)
