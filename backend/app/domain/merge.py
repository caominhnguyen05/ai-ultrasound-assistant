import re
from collections.abc import Mapping, Sequence

from app.ai.guardrails import AcceptedValue, RejectedCandidate
from app.domain.report import Evidence, FieldValue, ReportState

_NUMBER = re.compile(r"\d+(?:[.,]\d+)?")


def _spoken_number(quote: str, value: float) -> str:
    for m in _NUMBER.finditer(quote):
        if float(m.group().replace(",", ".")) == value:
            return m.group()
    return str(value)


NEWER_REJECTED = "newer_value_rejected"


def _flag_newer_rejections(
    state: ReportState,
    rejected: Sequence[RejectedCandidate],
    seq_by_utterance: Mapping[str, int],
) -> None:
    """D64: a dictated field whose evidence is older than a rejected candidate for the same
    field gets the warning `newer_value_rejected`; otherwise the warning is removed."""
    newest_rejected: dict[str, int] = {}
    for item in rejected:
        seq = seq_by_utterance.get(item.utterance_id)
        if seq is not None:
            newest_rejected[item.field] = max(newest_rejected.get(item.field, 0), seq)
    for key, field in state.fields.items():
        if field.source != "dictation":
            continue
        field.warnings = [w for w in field.warnings if w != NEWER_REJECTED]
        evidence_seqs = [seq_by_utterance.get(e.utterance_id) for e in field.evidence]
        known = [s for s in evidence_seqs if s is not None]
        if known and newest_rejected.get(key, 0) > max(known):
            field.warnings.append(NEWER_REJECTED)


def merge_accepted(
    state: ReportState,
    accepted: list[AcceptedValue],
    seq_by_utterance: Mapping[str, int],
    rejected: Sequence[RejectedCandidate] = (),
) -> ReportState:
    """Set dictated values. Per field the value from the highest-seq utterance wins.
    Manual fields are never touched; unmentioned fields stay as they are."""
    result = state.model_copy(deep=True)
    winners: dict[str, AcceptedValue] = {}
    for item in accepted:
        current = winners.get(item.field)
        if current is None or seq_by_utterance.get(item.utterance_id, 0) >= seq_by_utterance.get(
            current.utterance_id, 0
        ):
            winners[item.field] = item
    for key, item in winners.items():
        existing = result.fields.get(key)
        if existing is not None and existing.source == "manual":
            continue
        result.fields[key] = FieldValue(
            value=item.value,
            unit=item.unit,
            original=_spoken_number(item.quote, item.value),
            status="recorded",
            source="dictation",
            evidence=[Evidence(utterance_id=item.utterance_id, quote=item.quote)],
        )
    _flag_newer_rejections(result, rejected, seq_by_utterance)
    return result
