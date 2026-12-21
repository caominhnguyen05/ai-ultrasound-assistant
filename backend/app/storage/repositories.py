import time
import uuid
from datetime import UTC, date, datetime, timedelta, timezone
from typing import Literal

from sqlalchemy import func, select, true
from sqlalchemy.orm import Session

from app.api.schemas import (
    ExportOut,
    RejectedOut,
    ReportOut,
    SessionDetail,
    SessionPage,
    SessionSummary,
    UtteranceOut,
)
from app.core.errors import AppError
from app.domain.fields import Registry
from app.domain.report import ReportState, SectionI, new_report_state
from app.domain.search import search_key, search_term
from app.domain.utterance_result import result_from_json
from app.export.filename import export_filename
from app.storage.models import ExportRow, ReportRow, SessionRow, UtteranceRow

VN_TZ = timezone(timedelta(hours=7))


def session_not_found() -> AppError:
    return AppError("session_not_found", "Không tìm thấy phiên.", 404)


def today_vn() -> date:
    return datetime.now(UTC).astimezone(VN_TZ).date()


def create_session(
    db: Session, section_i: SectionI, registry: Registry, *, owner_sub: str
) -> uuid.UUID:
    row = SessionRow(
        owner_sub=owner_sub,
        patient_name=section_i.patient_name,
        patient_code=section_i.patient_code,
        search_key=search_key(section_i.patient_name, section_i.patient_code),
    )
    db.add(row)
    db.flush()
    state = new_report_state(section_i, today_vn(), registry)
    db.add(
        ReportRow(
            session_id=row.id,
            version=1,
            state=state.model_dump(mode="json"),
            utterance_basis=[],
        )
    )
    db.commit()
    return row.id


def retry_expired(row: UtteranceRow) -> bool:
    return (
        row.asr_status == "pending" and row.asr_meta.get("retry_until", float("inf")) <= time.time()
    )


def included_for_report(db: Session, session_id: uuid.UUID) -> list[UtteranceRow]:
    """Included utterances with a non-blank transcript: the set the report must reflect."""
    rows = db.scalars(
        select(UtteranceRow)
        .where(
            UtteranceRow.session_id == session_id,
            UtteranceRow.included.is_(True),
            UtteranceRow.asr_status == "done",
        )
        .order_by(UtteranceRow.seq)
    ).all()
    return [r for r in rows if (r.asr_text or "").strip()]


def utterance_out(row: UtteranceRow) -> UtteranceOut:
    expired = retry_expired(row)
    return UtteranceOut(
        id=row.id,
        seq=row.seq,
        asr_status="failed" if expired else row.asr_status,  # type: ignore[arg-type]
        asr_text=row.asr_text,
        included=row.included,
        no_speech_flag=row.no_speech_flag,
        error_code="asr_failed" if expired else row.error_code,
        duration_ms=row.duration_ms,
        created_at=row.created_at,
    )


def report_out(row: ReportRow) -> ReportOut:
    return ReportOut(
        version=row.version,
        state=ReportState.model_validate(row.state),
        utterance_basis=list(row.utterance_basis or []),
        exported_version=row.exported_version,
    )


def get_session_row(db: Session, session_id: uuid.UUID, *, owner_sub: str) -> SessionRow:
    """The one ownership check (D90): another doctor's session, a session with no owner and a
    missing session all answer the same 404."""
    row = db.get(SessionRow, session_id)
    if row is None or row.deleted_at is not None or row.owner_sub != owner_sub:
        raise session_not_found()
    return row


def load_detail(db: Session, session_id: uuid.UUID, *, owner_sub: str) -> SessionDetail:
    session = get_session_row(db, session_id, owner_sub=owner_sub)
    report = db.get(ReportRow, session_id)
    utterances = db.scalars(
        select(UtteranceRow).where(UtteranceRow.session_id == session_id).order_by(UtteranceRow.seq)
    ).all()
    assert report is not None
    return SessionDetail(
        id=session.id,
        created_at=session.created_at,
        utterances=[utterance_out(u) for u in utterances],
        report=report_out(report),
        rejected=stored_rejections(db, session_id),
        exports=[export_out(e) for e in list_exports(db, session_id)],
    )


def list_exports(db: Session, session_id: uuid.UUID) -> list[ExportRow]:
    return list(
        db.scalars(
            select(ExportRow)
            .where(ExportRow.session_id == session_id)
            .order_by(ExportRow.created_at.desc(), ExportRow.version.desc())
        ).all()
    )


def export_out(row: ExportRow) -> ExportOut:
    snapshot = ReportState.model_validate(row.snapshot)
    return ExportOut(
        id=row.id,
        version=row.version,
        created_at=row.created_at,
        filename=export_filename(snapshot, row.version),
    )


def stored_rejections(db: Session, session_id: uuid.UUID) -> list[RejectedOut]:
    """Guardrail rejections stored on the included utterances of the report basis, in seq
    order (D43, D69)."""
    report = db.get(ReportRow, session_id)
    basis = set(report.utterance_basis or []) if report else set()
    rows = db.scalars(
        select(UtteranceRow)
        .where(
            UtteranceRow.session_id == session_id,
            UtteranceRow.included.is_(True),
            UtteranceRow.extract_status == "done",
        )
        .order_by(UtteranceRow.seq)
    ).all()
    out: list[RejectedOut] = []
    for row in rows:
        if row.id not in basis or not row.extract_result:
            continue
        stored = result_from_json(
            row.extract_result, utterance_id=str(row.id), seq=row.seq, text=row.asr_text or ""
        )
        out += [
            RejectedOut(
                field=r.field,
                value=r.value,
                quote=r.quote,
                utterance_id=r.utterance_id,
                reason=r.reason,
            )
            for r in stored.rejected
        ]
    return out


def _escape_like(term: str) -> str:
    return term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _status(report: ReportRow) -> Literal["draft", "exported", "edited_after_export"]:
    if report.exported_version is None:
        return "draft"
    return "exported" if report.exported_version == report.version else "edited_after_export"


def list_sessions(
    db: Session, q: str | None, page: int, limit: int, *, owner_sub: str
) -> SessionPage:
    """Only the caller's sessions (D90); a NULL owner never matches."""
    matching = (
        select(SessionRow.id)
        .join(ReportRow, ReportRow.session_id == SessionRow.id)
        .where(SessionRow.deleted_at.is_(None), SessionRow.owner_sub == owner_sub)
    )
    term = search_term(q or "")
    if term:
        matching = matching.where(
            SessionRow.search_key.like(f"%{_escape_like(term)}%", escape="\\")
        )
    totals = select(func.count().label("total")).select_from(matching.subquery()).subquery()
    # PostgreSQL accepts a signed bigint offset. Beyond that range the page is necessarily empty.
    offset = min((page - 1) * limit, 2**63 - 1)
    ids = (
        matching.order_by(SessionRow.created_at.desc(), SessionRow.id.desc())
        .offset(offset)
        .limit(limit)
        .subquery()
    )
    count = select(func.count()).where(UtteranceRow.session_id == SessionRow.id).scalar_subquery()
    # Count and page use one database snapshot, including when the page contains no items.
    rows = db.execute(
        select(SessionRow, ReportRow, count, totals.c.total)
        .select_from(totals)
        .outerjoin(ids, true())
        .outerjoin(SessionRow, SessionRow.id == ids.c.id)
        .outerjoin(ReportRow, ReportRow.session_id == SessionRow.id)
        .order_by(SessionRow.created_at.desc(), SessionRow.id.desc())
    ).all()
    items = [
        SessionSummary(
            id=s.id,
            created_at=s.created_at,
            patient_name=s.patient_name,
            patient_code=s.patient_code,
            exam_date=date.fromisoformat(r.state["exam_date"]),
            status=_status(r),
            utterance_count=n,
            updated_at=r.updated_at,
        )
        for s, r, n, _ in rows
        if s is not None
    ]
    return SessionPage(items=items, total=rows[0].total, page=page, limit=limit)


def lock_report(
    db: Session, session_id: uuid.UUID, expected_version: int | None = None, *, owner_sub: str
) -> ReportRow:
    row = db.scalar(
        select(ReportRow)
        .where(ReportRow.session_id == session_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if row is None:
        raise session_not_found()
    get_session_row(db, session_id, owner_sub=owner_sub)
    if expected_version is not None and row.version != expected_version:
        raise AppError(
            "stale_version", "Báo cáo đã cập nhật. Vui lòng kiểm tra lại trước khi lưu.", 409
        )
    return row
