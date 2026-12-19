import logging
import time
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from app.ai.extract.base import PROMPT_VERSION, Extractor, ExtractorError, UtteranceInput
from app.ai.guardrails import RejectedCandidate, apply_guardrails
from app.api.schemas import ExtractResponse, RejectedOut
from app.domain.fields import Registry
from app.domain.merge import merge_accepted
from app.domain.report import ReportState
from app.storage import repositories as repo
from app.storage.models import ExtractionRunRow, ReportRow, UtteranceRow

logger = logging.getLogger("app.extraction")


def _included(db: Session, session_id: uuid.UUID) -> list[UtteranceRow]:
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


def _rejected_json(rejected: list[RejectedCandidate]) -> list[dict]:
    return [
        {
            "field": r.field,
            "value": r.value,
            "quote": r.quote,
            "utterance_id": r.utterance_id,
            "reason": r.reason.value,
        }
        for r in rejected
    ]


def _store_run(
    factory: sessionmaker[Session],
    session_id: uuid.UUID,
    *,
    basis: list[uuid.UUID],
    base_version: int,
    outcome: str,
    model: str,
    latency_ms: int,
    result_version: int | None = None,
    raw_output: dict | None = None,
    rejected: list[dict] | None = None,
) -> None:
    with factory() as db:
        db.add(
            ExtractionRunRow(
                session_id=session_id,
                basis=basis,
                base_version=base_version,
                result_version=result_version,
                outcome=outcome,
                raw_output=raw_output,
                rejected=rejected or [],
                model=model,
                prompt_version=PROMPT_VERSION,
                latency_ms=latency_ms,
            )
        )
        db.commit()


def _response(outcome: str, db: Session, session_id: uuid.UUID, rejected=None) -> ExtractResponse:
    report = db.get(ReportRow, session_id)
    assert report is not None
    return ExtractResponse(
        outcome=outcome,  # type: ignore[arg-type]
        report=repo.report_out(report),
        rejected=[RejectedOut(**r) for r in (rejected or [])],
    )


def _current_response(factory, session_id, outcome, rejected=None) -> ExtractResponse:
    with factory() as db:
        db.expire_all()
        return _response(outcome, db, session_id, rejected)


def run_extraction(
    factory: sessionmaker[Session],
    extractor: Extractor,
    registry: Registry,
    session_id: uuid.UUID,
) -> ExtractResponse:
    # 1. Snapshot (short read transaction)
    with factory() as db:
        repo.get_session_row(db, session_id)
        report = db.get(ReportRow, session_id)
        assert report is not None
        base_version = report.version
        rows = _included(db, session_id)
        inputs = [UtteranceInput(id=str(r.id), seq=r.seq, text=r.asr_text or "") for r in rows]
        texts = {str(r.id): r.asr_text or "" for r in rows}
        seqs = {str(r.id): r.seq for r in rows}
        basis = sorted(r.id for r in rows)
        if not rows:
            logger.info("extraction session=%s outcome=noop", session_id)
            return _response("noop", db, session_id)

    # 2. Provider call: no transaction or connection held
    started = time.perf_counter()
    model = getattr(extractor, "model_name", "unknown")
    try:
        output = extractor.extract(inputs, registry)
    except ExtractorError as exc:
        latency = int((time.perf_counter() - started) * 1000)
        outcome = "failed_provider" if exc.kind == "provider" else "failed_schema"
        _store_run(
            factory,
            session_id,
            basis=basis,
            base_version=base_version,
            outcome=outcome,
            model=model,
            latency_ms=latency,
        )
        logger.warning(
            "extraction session=%s outcome=%s code=%s latency_ms=%s",
            session_id,
            outcome,
            exc.code,
            latency,
        )
        return _current_response(factory, session_id, outcome)

    # 3. Guardrails
    result = apply_guardrails(output.candidates, texts, registry)
    rejected = _rejected_json(result.rejected)
    raw = {"candidates": [c.model_dump() for c in output.candidates]}

    # 4. Short transaction: lock the report, re-check the included set, merge against latest state
    with factory() as db:
        report = db.execute(
            select(ReportRow).where(ReportRow.session_id == session_id).with_for_update()
        ).scalar_one()
        if {r.id for r in _included(db, session_id)} != set(basis):
            db.rollback()
            _store_run(
                factory,
                session_id,
                basis=basis,
                base_version=base_version,
                outcome="discarded_stale",
                model=output.model,
                latency_ms=output.latency_ms,
                raw_output=raw,
                rejected=rejected,
            )
            logger.info("extraction session=%s outcome=discarded_stale", session_id)
            return _current_response(factory, session_id, "discarded_stale")
        merged = merge_accepted(
            ReportState.model_validate(report.state), result.accepted, seqs, result.rejected
        )
        report.state = merged.model_dump(mode="json")
        report.version = report.version + 1
        report.utterance_basis = basis
        db.add(
            ExtractionRunRow(
                session_id=session_id,
                basis=basis,
                base_version=base_version,
                result_version=report.version,
                outcome="applied",
                raw_output=raw,
                rejected=rejected,
                model=output.model,
                prompt_version=PROMPT_VERSION,
                latency_ms=output.latency_ms,
            )
        )
        db.commit()
        logger.info(
            "extraction session=%s outcome=applied accepted=%d rejected=%d latency_ms=%d",
            session_id,
            len(result.accepted),
            len(rejected),
            output.latency_ms,
        )
        return _response("applied", db, session_id, rejected)
