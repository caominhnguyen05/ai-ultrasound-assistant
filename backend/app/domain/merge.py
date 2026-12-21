"""Rebuild the report from the stored results of the included utterances (D69, D74, D75)."""

import re
from collections.abc import Mapping, Sequence
from dataclasses import dataclass

from app.ai.guardrails import AcceptedValue, RejectedCandidate
from app.domain.fields import FieldDef, Registry
from app.domain.report import Alternative, Evidence, FieldValue, ReportState
from app.domain.utterance_result import UtteranceResult

_NUMBER = re.compile(r"\d+(?:[.,]\d+)?")

NEWER_REJECTED = "newer_value_rejected"
EARLIER_DIFFERS = "earlier_value_differs"
RANGE = "range"
FS_MISMATCH = "fs_mismatch"
FS_TOLERANCE_PCT = 5.0  # PROPOSED, not clinically validated (D70)

Rank = tuple[int, int]


@dataclass
class _Pick:
    """One candidate value for a field: a single accepted item, or the items of one utterance
    combined (set and enum fields, D75)."""

    rank: Rank
    items: list[AcceptedValue]
    value: float | str | list[str] | None
    status: str
    detail: str | None

    @property
    def last(self) -> AcceptedValue:
        return self.items[-1]


def _norm(text: str) -> str:
    return " ".join(text.casefold().split())


def _number(text: str) -> float:
    return float(text.replace(",", "."))


def _position(result: UtteranceResult, item: AcceptedValue) -> int:
    """Where the value was spoken: the quote's last occurrence in the utterance plus, for
    numbers, the offset of the last spoken number in the quote equal to the value."""
    quote = _norm(item.quote)
    start = max(_norm(result.text).rfind(quote), 0)
    if not isinstance(item.value, int | float):
        return start
    spoken = _number(item.original.split()[0]) if item.original else item.value
    offsets = [m.start() for m in _NUMBER.finditer(quote) if _number(m.group()) == spoken]
    return start + (offsets[-1] if offsets else 0)


def _joined(details: list[str | None]) -> str | None:
    parts = [d for d in details if d]
    return "; ".join(dict.fromkeys(parts)) or None


def _combine(field: FieldDef, ranked: list[tuple[Rank, AcceptedValue]]) -> _Pick:
    """Combine the items of one utterance for one set or enum field (ranked ascending)."""
    items = [item for _, item in ranked]
    last = items[-1]
    status = last.status
    value = last.value
    if field.type == "set" and all(isinstance(i.value, list) for i in items):
        value = list(dict.fromkeys(code for i in items for code in i.value))  # type: ignore[union-attr]
    elif len({(i.status, str(i.value)) for i in items}) > 1:
        status = "uncertain"  # D75: one utterance said two different things for one row
    if any(i.status == "uncertain" for i in items):
        status = "uncertain"
    return _Pick(ranked[-1][0], items, value, status, _joined([i.detail for i in items]))


def _picks(field: FieldDef, ranked: list[tuple[Rank, AcceptedValue]]) -> list[_Pick]:
    if field.type in ("set", "enum"):
        by_utterance: dict[str, list[tuple[Rank, AcceptedValue]]] = {}
        for rank, item in ranked:
            by_utterance.setdefault(item.utterance_id, []).append((rank, item))
        return [_combine(field, group) for group in by_utterance.values()]
    return [_Pick(rank, [item], item.value, item.status, item.detail) for rank, item in ranked]


def _evidence(items: list[AcceptedValue]) -> list[Evidence]:
    return [Evidence(utterance_id=i.utterance_id, quote=i.quote) for i in items]


def _single(field: FieldDef, ranked: list[tuple[Rank, AcceptedValue]]) -> FieldValue:
    picks = _picks(field, ranked)
    winner = max(reversed(picks), key=lambda p: p.rank)  # on a tie the later item wins
    warnings = list(dict.fromkeys(w for i in winner.items for w in i.warnings))
    if any((p.status, p.value) != (winner.status, winner.value) for p in picks):
        warnings.append(EARLIER_DIFFERS)  # D74: informational, not a conflict
    return FieldValue(
        value=winner.value,
        unit=winner.last.unit,
        original=winner.last.original,
        detail=winner.detail,
        status=winner.status,  # type: ignore[arg-type]
        source="dictation",
        evidence=_evidence(winner.items),
        warnings=warnings,
    )


def _list(ranked: list[tuple[Rank, AcceptedValue]]) -> FieldValue:
    """D75: conclusions accumulate across included utterances in spoken order, no duplicates."""
    seen: set[str] = set()
    kept: list[AcceptedValue] = []
    for _, item in ranked:
        key = _norm(str(item.value or ""))
        if key and key not in seen:
            seen.add(key)
            kept.append(item)
    return FieldValue(
        value=[str(i.value) for i in kept],
        status="recorded",
        source="dictation",
        evidence=_evidence(kept),
    )


def _numeric(field: FieldValue | None) -> float | None:
    if field is None or isinstance(field.value, bool):
        return None
    return float(field.value) if isinstance(field.value, int | float) else None


def refresh_value_warnings(state: ReportState, registry: Registry) -> None:
    for key, field in state.fields.items():
        field.warnings = [w for w in field.warnings if w not in (RANGE, FS_MISMATCH)]
        definition = registry.get(key)
        value = _numeric(field)
        if field.source not in ("dictation", "manual") or definition is None or value is None:
            continue
        if definition.range and not definition.range[0] <= value <= definition.range[1]:
            field.warnings.append(RANGE)  # D34: warning only
    fs, lvidd, lvids = (state.fields.get(k) for k in ("fs", "lvidd", "lvids"))
    fs_value, d, s = _numeric(fs), _numeric(lvidd), _numeric(lvids)
    if (
        fs is not None
        and fs.source in ("dictation", "manual")
        and None not in (fs_value, d, s)
        and d
    ):
        computed = (d - s) / d * 100  # type: ignore[operator]
        if abs(fs_value - computed) > FS_TOLERANCE_PCT:  # type: ignore[operator]
            fs.warnings.append(FS_MISMATCH)  # D33: informational, FS is never derived


def _flag_newer_rejections(
    state: ReportState,
    rejected: Sequence[RejectedCandidate],
    seq_by_utterance: Mapping[str, int],
) -> None:
    """D64: a dictated field whose evidence is not newer than a rejected candidate for the same
    field (same or later utterance) gets the warning `newer_value_rejected`; otherwise the
    warning is removed."""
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
        # extended 2026-12-20: a rejection in the same utterance as the evidence also counts
        if known and newest_rejected.get(key, 0) >= max(known):
            field.warnings.append(NEWER_REJECTED)


def _differs(definition: FieldDef, current: FieldValue, proposed: FieldValue) -> bool:
    def normalized(item: FieldValue):
        value = item.value
        if isinstance(value, list):
            parts = [_norm(s) for s in value]
            value = sorted(parts) if definition.type == "set" else parts
        elif isinstance(value, str):
            value = _norm(value)
        return value, item.status, item.unit, _norm(item.detail or "")

    return normalized(current) != normalized(proposed)


def rebuild_report(
    state: ReportState, results: Sequence[UtteranceResult], registry: Registry
) -> ReportState:
    """D69: rebuild dictated fields from the stored results of the included utterances, with
    the per-type rules of D74/D75. Manual and default values stay protected. Dictated fields
    with no supporting result return to unrecorded."""
    out = state.model_copy(deep=True)
    ranked: dict[str, list[tuple[Rank, AcceptedValue]]] = {}
    for result in results:
        for item in result.accepted:
            if registry.get(item.field) is not None:
                rank = (result.seq, _position(result, item))
                ranked.setdefault(item.field, []).append((rank, item))
    for items in ranked.values():
        items.sort(key=lambda x: x[0])
    for key in list(dict.fromkeys([*out.fields, *ranked])):
        existing = out.fields.get(key)
        definition = registry.get(key)
        suggested = None
        if key in ranked and definition is not None:
            suggested = (
                _list(ranked[key])
                if definition.type == "list"
                else _single(definition, ranked[key])
            )
        if existing is not None and existing.source in ("manual", "default"):
            existing.conflict = None
            if suggested and definition:
                reviewed = {e.utterance_id for e in existing.reviewed}
                if any(e.utterance_id not in reviewed for e in suggested.evidence) and _differs(
                    definition, existing, suggested
                ):
                    existing.conflict = [Alternative.model_validate(suggested.model_dump())]
        elif suggested:
            out.fields[key] = suggested
        elif existing is not None and existing.source == "dictation":
            out.fields[key] = FieldValue()
    refresh_value_warnings(out, registry)
    seqs = {r.utterance_id: r.seq for r in results}
    _flag_newer_rejections(out, [x for r in results for x in r.rejected], seqs)
    return out
