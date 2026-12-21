"""Validate doctor changes against the locked report and the form registry."""

import uuid

from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.schemas import BlankChange, ReportPatch, Resolution, SetChange, TextChange
from app.core.errors import AppError
from app.domain.fields import FieldDef, Registry
from app.domain.merge import refresh_value_warnings
from app.domain.report import Evidence, FieldValue, ReportState, SectionI
from app.domain.search import search_key
from app.domain.utterance_result import result_from_json
from app.storage import repositories as repo
from app.storage.models import ReportRow, UtteranceRow


def invalid() -> AppError:
    return AppError("invalid_change", "Giá trị hoặc đơn vị không hợp lệ.", 422)


def _text(state: ReportState, change: TextChange, registry: Registry) -> None:
    key = change.field
    value = (change.value or "").strip() or None
    if change.op == "note":
        definition = registry.get(key.removesuffix("_note"))
        if not key.endswith("_note") or not definition or definition.section != "III":
            raise invalid()
        if value:
            state.notes[key] = value
        else:
            state.notes.pop(key, None)
        return
    if key not in SectionI.model_fields:
        raise invalid()
    try:
        state.section_i = SectionI.model_validate({**state.section_i.model_dump(), key: value})
    except ValidationError:
        raise invalid() from None


def _manual(change: SetChange, definition: FieldDef) -> FieldValue:
    value = change.value
    detail = (change.detail or "").strip() or None
    if change.unit != definition.unit or (detail and not definition.detail_label):
        raise invalid()
    codes = {option.code for option in definition.options}
    if definition.type == "number":
        if not isinstance(value, float):
            raise invalid()
    elif definition.type in ("enum", "text"):
        if not isinstance(value, str) or not value.strip():
            raise invalid()
        value = value.strip()
        if definition.type == "enum" and value not in codes:
            raise invalid()
    else:
        if not isinstance(value, list) or not value or any(not s.strip() for s in value):
            raise invalid()
        value = [s.strip() for s in value]
        if definition.type == "set" and (len(set(value)) != len(value) or not set(value) <= codes):
            raise invalid()
    return FieldValue(
        value=value, status="recorded", source="manual", unit=change.unit, detail=detail
    )


def _resolve(old: FieldValue, change: Resolution, definition: FieldDef) -> FieldValue:
    if not old.conflict:
        raise AppError("no_conflict", "Giá trị này không còn cần đối chiếu.", 409)
    if change.choice == "keep_manual":
        return old.model_copy(update={"conflict": None, "source": "manual"})
    candidate = old.conflict[0]
    if candidate.status == "not_assessed":
        return FieldValue(status="not_assessed", source="manual")
    if candidate.status != "recorded" or candidate.value is None:
        raise invalid()
    return _manual(
        SetChange(
            op="set",
            field=definition.key,
            value=candidate.value,
            unit=candidate.unit,
            detail=candidate.detail,
        ),
        definition,
    )


def _reviewed(
    db: Session, report: ReportRow
) -> tuple[dict[str, list[Evidence]], dict[str, list[str]]]:
    rejected: dict[str, list[str]] = {}
    seen: dict[str, list[Evidence]] = {}
    rows = db.scalars(
        select(UtteranceRow)
        .where(
            UtteranceRow.session_id == report.session_id,
            UtteranceRow.id.in_(report.utterance_basis or []),
            UtteranceRow.included.is_(True),
            UtteranceRow.extract_status == "done",
        )
        .order_by(UtteranceRow.seq.desc())
    )
    for row in rows:
        result = result_from_json(
            row.extract_result or {}, utterance_id=str(row.id), seq=row.seq, text=row.asr_text or ""
        )
        for item in result.accepted:
            seen.setdefault(item.field, []).append(
                Evidence(utterance_id=str(row.id), quote=item.quote)
            )
        for rejection in result.rejected:
            rejected.setdefault(rejection.field, []).append(str(row.id))
    return seen, rejected


def apply_changes(
    db: Session, session_id: uuid.UUID, patch: ReportPatch, registry: Registry, *, owner_sub: str
) -> ReportRow:
    report = repo.lock_report(db, session_id, patch.expected_version, owner_sub=owner_sub)
    before = ReportState.model_validate(report.state)
    state = before.model_copy(deep=True)
    if len({c.field for c in patch.changes}) != len(patch.changes):
        raise invalid()
    reviewed, rejected = (
        _reviewed(db, report)
        if any(not isinstance(c, TextChange) for c in patch.changes)
        else ({}, {})
    )
    for change in patch.changes:
        key = change.field
        if isinstance(change, TextChange):
            _text(state, change, registry)
            continue
        definition = registry.get(key)
        if definition is None:
            raise invalid()
        old = state.fields.get(key, FieldValue())
        if isinstance(change, BlankChange):
            if change.op == "not_assessed" and definition.type == "list":
                raise invalid()
            value = FieldValue(
                source="manual", status="unrecorded" if change.op == "clear" else "not_assessed"
            )
        elif isinstance(change, Resolution):
            value = _resolve(old, change, definition)
        else:
            value = _manual(change, definition)
        # Keep previous reviews even when an utterance is temporarily excluded.
        value.reviewed = [*reviewed.get(key, [])]
        value.reviewed.extend(e for e in old.reviewed if e not in value.reviewed)
        value.reviewed_rejections = list(
            dict.fromkeys([*old.reviewed_rejections, *rejected.get(key, [])])
        )
        state.fields[key] = value
    refresh_value_warnings(state, registry)
    if state != before:
        session = repo.get_session_row(db, session_id, owner_sub=owner_sub)
        session.patient_name = state.section_i.patient_name
        session.patient_code = state.section_i.patient_code
        session.search_key = search_key(session.patient_name, session.patient_code)
        report.state = state.model_dump(mode="json")
        report.version += 1
    return report
