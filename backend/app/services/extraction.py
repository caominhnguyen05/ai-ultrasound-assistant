"""Per-utterance extraction (D69).

Each included utterance that still needs extraction is sent to the LLM alone, outside any
transaction (D46). Its guardrail-checked result is stored on the utterance, and the report is
rebuilt from the stored results of all included utterances in one short locked transaction.
"""

import logging
import time
import uuid
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from app.ai.extract.base import PROMPT_VERSION, Extractor, ExtractorError, UtteranceInput
from app.ai.guardrails import apply_guardrails
from app.api.schemas import ExtractResponse, RejectedOut
from app.domain.fields import Registry
from app.domain.merge import rebuild_report
from app.domain.report import ReportState
from app.domain.utterance_result import result_from_json, result_to_json
from app.storage import repositories as repo
from app.storage.models import ExtractionRunRow, ReportRow, UtteranceRow

logger = logging.getLogger("app.extraction")


@dataclass
class _Call:
    """Outcome of one LLM call for one utterance."""

    utterance_id: uuid.UUID
    outcome: str  # applied | failed_provider | failed_schema
    model: str
    latency_ms: int
    result: dict | None = None
    raw_output: dict | None = None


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


def _call_one(
    extractor: Extractor, registry: Registry, uid: uuid.UUID, seq: int, text: str
) -> _Call:
    model = getattr(extractor, "model_name", "unknown")
    started = time.perf_counter()
    try:
        output = extractor.extract([UtteranceInput(id=str(uid), seq=seq, text=text)], registry)
    except ExtractorError as exc:
        latency = int((time.perf_counter() - started) * 1000)
        outcome = "failed_provider" if exc.kind == "provider" else "failed_schema"
        logger.warning("extraction utterance=%s outcome=%s code=%s", uid, outcome, exc.code)
        return _Call(uid, outcome, model, latency)
    # Only this utterance's text is given to the guardrails: a candidate tagged with any other
    # utterance id is rejected as `schema`.
    checked = apply_guardrails(output.candidates, {str(uid): text}, registry)
    return _Call(
        uid,
        "applied",
        output.model,
        output.latency_ms,
        result=result_to_json(checked.accepted, checked.rejected),
        raw_output={"candidates": [c.model_dump() for c in output.candidates]},
    )


def _response(db: Session, session_id: uuid.UUID, outcome: str) -> ExtractResponse:
    report = db.get(ReportRow, session_id)
    assert report is not None
    basis = set(report.utterance_basis or [])
    rejected: list[RejectedOut] = []
    for row in _included(db, session_id):
        if row.id in basis and row.extract_status == "done" and row.extract_result:
            stored = result_from_json(
                row.extract_result, utterance_id=str(row.id), seq=row.seq, text=row.asr_text or ""
            )
            rejected += [
                RejectedOut(
                    field=r.field,
                    value=r.value,
                    quote=r.quote,
                    utterance_id=r.utterance_id,
                    reason=r.reason,
                )
                for r in stored.rejected
            ]
    return ExtractResponse(
        outcome=outcome,  # type: ignore[arg-type]
        report=repo.report_out(report),
        rejected=rejected,
    )


def run_extraction(
    factory: sessionmaker[Session],
    extractor: Extractor,
    registry: Registry,
    session_id: uuid.UUID,
) -> ExtractResponse:
    # 1. Snapshot (short read): included utterances that still need extraction
    with factory() as db:
        repo.get_session_row(db, session_id)
        report = db.get(ReportRow, session_id)
        assert report is not None
        base_version = report.version
        included = _included(db, session_id)
        todo = [(r.id, r.seq, r.asr_text or "") for r in included if r.extract_status != "done"]
        done_ids = sorted(r.id for r in included if r.extract_status == "done")
        in_sync = done_ids == sorted(report.utterance_basis or [])
    # Nothing to send and the basis already matches the included results: nothing to do.
    # If an included utterance left the set, the rebuild below runs with no LLM call.
    if not todo and in_sync:
        logger.info("extraction session=%s outcome=noop", session_id)
        with factory() as db:
            return _response(db, session_id, "noop")

    # 2. One LLM call per utterance; no transaction or connection held
    calls = [_call_one(extractor, registry, uid, seq, text) for uid, seq, text in todo]

    # 3. Short transaction: store results, rebuild the report from all included results
    with factory() as db:
        report = db.execute(
            select(ReportRow).where(ReportRow.session_id == session_id).with_for_update()
        ).scalar_one()
        for call in calls:
            row = db.get(UtteranceRow, call.utterance_id)
            if row is None:
                continue
            if call.outcome == "applied":
                row.extract_status = "done"
                row.extract_result = call.result
            else:
                row.extract_status = "failed"
        db.flush()
        current = [r for r in _included(db, session_id) if r.extract_status == "done"]
        results = [
            result_from_json(
                r.extract_result or {}, utterance_id=str(r.id), seq=r.seq, text=r.asr_text or ""
            )
            for r in current
        ]
        old_state = ReportState.model_validate(report.state)
        new_state = rebuild_report(old_state, results, registry)
        basis = sorted(r.id for r in current)
        changed = new_state != old_state or basis != sorted(report.utterance_basis or [])
        if changed:
            report.state = new_state.model_dump(mode="json")
            report.version = report.version + 1
            report.utterance_basis = basis
        for call in calls:
            db.add(
                ExtractionRunRow(
                    session_id=session_id,
                    basis=[call.utterance_id],
                    base_version=base_version,
                    result_version=report.version
                    if changed and call.outcome == "applied"
                    else None,
                    outcome=call.outcome,
                    raw_output=call.raw_output,
                    rejected=(call.result or {}).get("rejected", []),
                    model=call.model,
                    prompt_version=PROMPT_VERSION,
                    latency_ms=call.latency_ms,
                )
            )
        db.commit()

        outcomes = {c.outcome for c in calls}
        if "failed_provider" in outcomes:
            outcome = "failed_provider"
        elif "failed_schema" in outcomes:
            outcome = "failed_schema"
        else:
            outcome = "applied" if changed else "noop"
        logger.info(
            "extraction session=%s outcome=%s calls=%d failed=%d latency_ms=%d",
            session_id,
            outcome,
            len(calls),
            sum(c.outcome != "applied" for c in calls),
            sum(c.latency_ms for c in calls),
        )
        return _response(db, session_id, outcome)
