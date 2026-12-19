import re
from collections.abc import Mapping

from app.ai.guardrails import AcceptedValue
from app.domain.report import Evidence, FieldValue, ReportState

_NUMBER = re.compile(r"\d+(?:[.,]\d+)?")


def _spoken_number(quote: str, value: float) -> str:
    for m in _NUMBER.finditer(quote):
        if float(m.group().replace(",", ".")) == value:
            return m.group()
    return str(value)


def merge_accepted(
    state: ReportState, accepted: list[AcceptedValue], seq_by_utterance: Mapping[str, int]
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
    return result
