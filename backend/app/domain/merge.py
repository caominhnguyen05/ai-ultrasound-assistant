import re
from collections.abc import Mapping, Sequence

from app.ai.guardrails import AcceptedValue, RejectedCandidate
from app.domain.report import Evidence, FieldValue, ReportState
from app.domain.utterance_result import UtteranceResult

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


def _norm(text: str) -> str:
    return " ".join(text.casefold().split())


def _position(result: UtteranceResult, item: AcceptedValue) -> int:
    """Where the value was spoken: the quote's last occurrence in the utterance plus the offset
    of the last number in the quote equal to the value (a quote may span several values)."""
    quote = _norm(item.quote)
    start = max(_norm(result.text).rfind(quote), 0)
    offsets = [
        m.start()
        for m in _NUMBER.finditer(quote)
        if float(m.group().replace(",", ".")) == item.value
    ]
    return start + (offsets[-1] if offsets else 0)


def rebuild_report(state: ReportState, results: Sequence[UtteranceResult]) -> ReportState:
    """D69: rebuild dictated fields from the stored results of the included utterances.
    Per field the accepted value with the highest (seq, quote position) wins. Dictated fields
    with no supporting result return to unrecorded. Manual and default fields are untouched."""
    out = state.model_copy(deep=True)
    winners: dict[str, tuple[tuple[int, int], AcceptedValue]] = {}
    for result in results:
        for item in result.accepted:
            rank = (result.seq, _position(result, item))
            current = winners.get(item.field)
            if current is None or rank >= current[0]:
                winners[item.field] = (rank, item)
    for key, existing in list(out.fields.items()):
        if existing.source in ("manual", "default"):
            continue
        if key in winners:
            item = winners[key][1]
            out.fields[key] = FieldValue(
                value=item.value,
                unit=item.unit,
                original=_spoken_number(item.quote, item.value),
                status="recorded",
                source="dictation",
                evidence=[Evidence(utterance_id=item.utterance_id, quote=item.quote)],
            )
        elif existing.source == "dictation":
            out.fields[key] = FieldValue()
    seqs = {r.utterance_id: r.seq for r in results}
    _flag_newer_rejections(out, [x for r in results for x in r.rejected], seqs)
    return out
