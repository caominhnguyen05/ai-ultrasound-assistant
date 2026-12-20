"""Deterministic evidence checks on LLM candidates (SPEC §5.3, D72, D73).

Guardrails check evidence only: the quote, numbers and units, valid options and verbatim text.
Which row of the form a statement belongs to is decided by the LLM (D72).
"""

import re
from collections.abc import Mapping
from dataclasses import dataclass
from enum import StrEnum
from typing import Literal

from app.ai.extract.base import Candidate
from app.domain.fields import FieldDef, Registry

_NUMBER = re.compile(r"\d+(?:[.,]\d+)?")

BINDING_UNVERIFIED = "binding_unverified"
UNIT_MISSING = "unit_missing"

Status = Literal["recorded", "uncertain", "not_assessed"]
Value = float | str | list[str] | None


class RejectReason(StrEnum):
    schema = "schema"
    quote_not_found = "quote_not_found"
    value_mismatch = "value_mismatch"
    binding = "binding"
    unit_missing = "unit_missing"  # no longer produced (D73); kept so S2a results still parse
    unit_mismatch = "unit_mismatch"
    option_invalid = "option_invalid"
    text_not_in_quote = "text_not_in_quote"


@dataclass(frozen=True)
class AcceptedValue:
    field: str
    value: Value
    unit: str | None
    quote: str
    utterance_id: str
    status: Status = "recorded"
    original: str | None = None  # spoken number and unit, only when a unit was converted
    detail: str | None = None
    warnings: tuple[str, ...] = ()


@dataclass(frozen=True)
class RejectedCandidate:
    field: str
    value: Value
    quote: str
    utterance_id: str
    reason: RejectReason


@dataclass(frozen=True)
class GuardrailResult:
    accepted: list[AcceptedValue]
    rejected: list[RejectedCandidate]


class _Reject(Exception):
    def __init__(self, reason: RejectReason) -> None:
        self.reason = reason


def _norm(text: str) -> str:
    return " ".join(text.casefold().split())


def _number(text: str) -> float:
    return float(text.replace(",", "."))


def _span(text: str, source: str) -> str | None:
    """The characters of `source` that match `text` after normalization (case, whitespace)."""
    chars: list[str] = []
    index: list[int] = []
    for i, ch in enumerate(source):
        if ch.isspace():
            if chars and chars[-1] != " ":
                chars.append(" ")
                index.append(i)
            continue
        folded = ch.casefold()
        chars.extend(folded)
        index.extend([i] * len(folded))
    target = _norm(text)
    start = "".join(chars).find(target) if target else -1
    if start < 0:
        return None
    end = index[start + len(target) - 1] + 1
    return source[index[start] : end].strip()


# ---------------------------------------------------------------- numbers


def _alias_spans(quote: str, registry: Registry) -> list[tuple[int, int, str]]:
    spans: list[tuple[int, int, str]] = []
    for f in registry.all():
        for alias in sorted(f.aliases, key=len, reverse=True):
            # D63: a hyphen may sit inside the name (LVID-D) and digits may follow it (LVIDD48),
            # but the name must not touch a letter on either side (EFX62, SEF 62).
            body = "-?".join(re.escape(ch) for ch in alias.casefold())
            pattern = rf"(?<!\w){body}(?![^\W\d])"
            spans += [(m.start(), m.end(), f.key) for m in re.finditer(pattern, quote)]
    return spans


_LISTED_GAP = re.compile(r"[\s,;/&-]*(?:và)?[\s,;/&-]*")


def _listed_together(text: str, names: list[tuple[int, int, str]]) -> bool:
    """Names separated only by punctuation or "và" ("LVIDd và LVIDs lần lượt 48 và 32")."""
    ordered = sorted(names)
    return all(
        _LISTED_GAP.fullmatch(text[prev[1] : nxt[0]])
        for prev, nxt in zip(ordered, ordered[1:], strict=False)
    )


def _binding(
    text: str, span: tuple[int, int], field: str, value: float, registry: Registry
) -> tuple[Literal["ok", "unverifiable", "wrong"], list[re.Match]]:
    """D73: classify the numbers equal to `value` inside the quote's span of the (normalized)
    utterance by the field names spoken between the previous number and that number. The whole
    utterance is used, so a short quote cannot hide the name spoken before the number."""
    aliases = _alias_spans(text, registry)
    numbers = list(_NUMBER.finditer(text))
    ok: list[re.Match] = []
    unverifiable: list[re.Match] = []
    for i, num in enumerate(numbers):
        if not (span[0] <= num.start() < span[1]) or _number(num.group()) != value:
            continue
        lower = numbers[i - 1].end() if i > 0 else 0
        group = [a for a in aliases if a[0] >= lower and a[1] <= num.start()]
        keys = {key for _, _, key in group}
        if keys == {field}:
            ok.append(num)
        elif not group or (field in keys and _listed_together(text, group)):
            unverifiable.append(num)
    if ok:
        return "ok", ok
    if unverifiable:
        return "unverifiable", unverifiable
    return "wrong", []


def _unit_names(field: FieldDef) -> set[str]:
    names = {field.unit or "", *field.unit_aliases}
    for conv in field.conversions:
        names |= {conv.unit, *conv.aliases}
    return {n.casefold() for n in names if n}


def _spoken_unit(quote: str, num: re.Match, field: FieldDef) -> tuple[str, float] | None:
    """The unit token right after the number: (unit name, factor to the canonical unit)."""
    rest = quote[num.end() :].lstrip()
    tokens = [(a, field.unit or "", 1.0) for a in field.unit_aliases]
    for conv in field.conversions:
        tokens += [(a, conv.unit, conv.factor) for a in conv.aliases]
    for alias, unit, factor in sorted(tokens, key=lambda t: len(t[0]), reverse=True):
        a = alias.casefold()
        if rest.startswith(a) and not (a[-1].isalpha() and rest[len(a) : len(a) + 1].isalpha()):
            return unit, factor
    return None


def _check_number(
    cand: Candidate, quote: str, utterance: str, field: FieldDef, registry: Registry
) -> AcceptedValue:
    if cand.value is None or cand.options:
        raise _Reject(RejectReason.schema)
    if not any(_number(n.group()) == cand.value for n in _NUMBER.finditer(quote)):
        raise _Reject(RejectReason.value_mismatch)
    text = _norm(utterance)
    start = text.find(quote)
    kind, bound = _binding(text, (start, start + len(quote)), field.key, cand.value, registry)
    if kind == "wrong":
        raise _Reject(RejectReason.binding)
    if cand.unit is not None and cand.unit.casefold() not in _unit_names(field):
        raise _Reject(RejectReason.unit_mismatch)
    warnings = [BINDING_UNVERIFIED] if kind == "unverifiable" else []
    value, original = cand.value, None
    spoken = next((u for u in (_spoken_unit(text, n, field) for n in bound) if u), None)
    if spoken is None:
        warnings.append(UNIT_MISSING)  # D31: no conversion without a spoken unit
    else:
        unit, factor = spoken
        if factor != 1.0:
            number = next(n.group() for n in bound if _spoken_unit(text, n, field) == spoken)
            value, original = round(cand.value * factor, 3), f"{number} {unit}"
    return AcceptedValue(
        field=field.key,
        value=value,
        unit=field.unit,
        quote=cand.quote,
        utterance_id=cand.utterance_id,
        status="uncertain" if warnings else "recorded",
        original=original,
        warnings=tuple(warnings),
    )


# ---------------------------------------------------------------- choices and text


def _verbatim(cand: Candidate, quote: str, utterance: str) -> str:
    text = cand.text or ""
    if _norm(text) not in quote:
        raise _Reject(RejectReason.text_not_in_quote)
    span = _span(text, utterance)
    if span is None:
        raise _Reject(RejectReason.text_not_in_quote)
    return span


def _check_choice(cand: Candidate, quote: str, utterance: str, field: FieldDef) -> AcceptedValue:
    valid = [o.code for o in field.options]
    options = list(dict.fromkeys(cand.options))
    if not options or any(o not in valid for o in options):
        raise _Reject(RejectReason.option_invalid)
    if field.type == "enum" and len(cand.options) != 1:
        raise _Reject(RejectReason.option_invalid)
    detail = None
    if field.detail_label and cand.text is not None and cand.text.strip():
        detail = _verbatim(cand, quote, utterance)
    return AcceptedValue(
        field=field.key,
        value=options[0] if field.type == "enum" else options,
        unit=None,
        quote=cand.quote,
        utterance_id=cand.utterance_id,
        detail=detail,
    )


def _check_text(cand: Candidate, quote: str, utterance: str, field: FieldDef) -> AcceptedValue:
    if cand.text is None or not cand.text.strip():
        raise _Reject(RejectReason.schema)
    text = _verbatim(cand, quote, utterance)
    if field.type == "list":
        text = text[:1].upper() + text[1:]  # D38: sentence-initial capital only
    return AcceptedValue(
        field=field.key, value=text, unit=None, quote=cand.quote, utterance_id=cand.utterance_id
    )


# ---------------------------------------------------------------- entry point


def _check(cand: Candidate, utterances: Mapping[str, str], registry: Registry) -> AcceptedValue:
    field = registry.get(cand.field)
    utterance = utterances.get(cand.utterance_id)
    if field is None or utterance is None:
        raise _Reject(RejectReason.schema)
    quote = _norm(cand.quote)
    if not quote or quote not in _norm(utterance):
        raise _Reject(RejectReason.quote_not_found)
    if cand.not_assessed:
        # a number next to "not assessed" could replace a measurement: reject it. Extra options
        # or text are dropped (user decision 2026-12-20).
        if field.type == "list" or cand.value is not None:
            raise _Reject(RejectReason.schema)
        return AcceptedValue(
            field=field.key,
            value=None,
            unit=None,
            quote=cand.quote,
            utterance_id=cand.utterance_id,
            status="not_assessed",
        )
    if field.type == "number":
        return _check_number(cand, quote, utterance, field, registry)
    if field.type in ("enum", "set"):
        return _check_choice(cand, quote, utterance, field)
    return _check_text(cand, quote, utterance, field)


def _rejected_value(cand: Candidate) -> Value:
    if cand.value is not None:
        return cand.value
    if cand.options:
        return list(cand.options)
    return cand.text


def apply_guardrails(
    candidates: list[Candidate], utterances: Mapping[str, str], registry: Registry
) -> GuardrailResult:
    accepted: list[AcceptedValue] = []
    rejected: list[RejectedCandidate] = []
    for cand in candidates:
        try:
            accepted.append(_check(cand, utterances, registry))
        except _Reject as exc:
            rejected.append(
                RejectedCandidate(
                    cand.field, _rejected_value(cand), cand.quote, cand.utterance_id, exc.reason
                )
            )
    return GuardrailResult(accepted, rejected)
