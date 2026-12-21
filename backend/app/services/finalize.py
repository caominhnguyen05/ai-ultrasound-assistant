"""Finalize: check SPEC §6, store a snapshot export and its DOCX in one transaction (D47, D83)."""

import logging
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.schemas import ExportOut, FinalizeRequest
from app.core.errors import AppError
from app.domain.fields import Registry
from app.domain.report import ReportState
from app.export.docx_renderer import ExportError, render_docx
from app.export.filename import export_filename
from app.storage import repositories as repo
from app.storage.audio_store import AudioStore
from app.storage.models import ExportRow, ReportRow, UtteranceRow

logger = logging.getLogger("app.finalize")

DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"


def export_out(row: ExportRow) -> ExportOut:
    snapshot = ReportState.model_validate(row.snapshot)
    return ExportOut(
        id=row.id,
        version=row.version,
        created_at=row.created_at,
        filename=export_filename(snapshot, row.version),
    )


def export_key(session_id: uuid.UUID, export_id: uuid.UUID) -> str:
    return f"sessions/{session_id}/exports/{export_id}.docx"


def _check(db: Session, report: ReportRow, request: FinalizeRequest, registry: Registry) -> None:
    """The SPEC §6 checks after the version check, in order; the first failure wins."""
    state = ReportState.model_validate(report.state)
    if any(field.conflict for field in state.fields.values()):
        raise AppError("conflict_unresolved", "Còn giá trị chưa giải quyết xung đột.", 409)
    included = db.scalars(
        select(UtteranceRow).where(
            UtteranceRow.session_id == report.session_id, UtteranceRow.included.is_(True)
        )
    ).all()
    if any(row.asr_status != "done" or repo.retry_expired(row) for row in included):
        raise AppError("utterances_not_ready", "Còn lượt ghi âm đang xử lý hoặc bị lỗi.", 409)
    expected = sorted(row.id for row in repo.included_for_report(db, report.session_id))
    if expected != sorted(report.utterance_basis or []):
        raise AppError("report_out_of_sync", "Báo cáo chưa phản ánh tất cả lượt ghi âm.", 409)
    blank = blank_fields(state, registry)
    if blank and not request.blank_fields_acknowledged:
        raise AppError("blank_fields_not_acknowledged", "Cần xác nhận các mục để trống.", 422)


def blank_fields(state: ReportState, registry: Registry) -> list[str]:
    return [
        d.key
        for d in registry.all()
        if d.key not in state.fields or state.fields[d.key].status == "unrecorded"
    ]


def finalize(
    db: Session,
    store: AudioStore,
    registry: Registry,
    session_id: uuid.UUID,
    request: FinalizeRequest,
) -> tuple[ExportRow, ReportRow]:
    """Caller runs this inside one transaction; any exception rolls everything back."""
    report = repo.lock_report(db, session_id, request.expected_version)
    _check(db, report, request, registry)
    if report.exported_version == report.version:
        existing = db.scalar(
            select(ExportRow)
            .where(ExportRow.session_id == session_id, ExportRow.version == report.version)
            .order_by(ExportRow.created_at.desc())
            .limit(1)
        )
        if existing is not None:
            logger.info("finalize session=%s version=%s outcome=repeat", session_id, report.version)
            return existing, report
    row = ExportRow(
        id=uuid.uuid4(),
        session_id=session_id,
        version=report.version,
        snapshot=report.state,
        file_key="",
    )
    row.file_key = export_key(session_id, row.id)
    try:
        data = render_docx(ReportState.model_validate(row.snapshot), registry)
    except ExportError:
        logger.error("finalize session=%s outcome=render_failed", session_id)
        raise AppError("export_render_failed", "Không tạo được tệp DOCX.", 500) from None
    try:
        store.put(row.file_key, data, DOCX_MIME)
    except Exception as exc:  # any storage failure aborts the export
        logger.error(
            "finalize session=%s outcome=storage_failed type=%s", session_id, type(exc).__name__
        )
        raise AppError("export_storage_failed", "Không lưu được tệp DOCX.", 502) from None
    db.add(row)
    report.exported_version = report.version
    db.flush()
    db.refresh(row)
    logger.info("finalize session=%s version=%s outcome=exported", session_id, report.version)
    return row, report
