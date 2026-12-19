import re
from collections.abc import Mapping
from dataclasses import dataclass
from enum import StrEnum

from app.ai.extract.base import Candidate
from app.domain.fields import FieldDef, Registry

_NUMBER = re.compile(r"\d+(?:[.,]\d+)?")


class RejectReason(StrEnum):
    schema = "schema"
    quote_not_found = "quote_not_found"
    value_mismatch = "value_mismatch"
    binding = "binding"
    unit_missing = "unit_missing"
    unit_mismatch = "unit_mismatch"


@dataclass(frozen=True)
class AcceptedValue:
    field: str
    value: float
    unit: str
    quote: str
    utterance_id: str


@dataclass(frozen=True)
class RejectedCandidate:
    field: str
    value: float | None
    quote: str
    utterance_id: str
    reason: RejectReason


@dataclass(frozen=True)
class GuardrailResult:
    accepted: list[AcceptedValue]
    rejected: list[RejectedCandidate]


def _norm(text: str) -> str:
    return " ".join(text.casefold().split())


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


def _bound_numbers(quote: str, field: str, value: float, registry: Registry) -> list[re.Match]:
    """Numbers equal to value that are the first number after the nearest preceding alias,
    where that alias belongs to `field`."""
    aliases = _alias_spans(quote, registry)
    numbers = list(_NUMBER.finditer(quote))
    result = []
    for i, num in enumerate(numbers):
        if float(num.group().replace(",", ".")) != value:
            continue
        before = [a for a in aliases if a[1] <= num.start()]
        if not before:
            continue
        nearest = max(before, key=lambda a: a[1])
        if nearest[2] != field:
            continue
        if i > 0 and numbers[i - 1].end() > nearest[1]:
            continue  # another number sits between the alias and this one
        result.append(num)
    return result


def _has_unit_after(quote: str, num: re.Match, field: FieldDef) -> bool:
    rest = quote[num.end() :].lstrip()
    for alias in field.unit_aliases:
        a = alias.casefold()
        if rest.startswith(a) and not (a[-1].isalpha() and rest[len(a) : len(a) + 1].isalpha()):
            return True
    return False


def _check(
    cand: Candidate, utterances: Mapping[str, str], registry: Registry
) -> RejectReason | None:
    field = registry.get(cand.field)
    text = utterances.get(cand.utterance_id)
    if field is None or text is None:
        return RejectReason.schema
    quote = _norm(cand.quote)
    if not quote or quote not in _norm(text):
        return RejectReason.quote_not_found
    if not any(float(n.group().replace(",", ".")) == cand.value for n in _NUMBER.finditer(quote)):
        return RejectReason.value_mismatch
    bound = _bound_numbers(quote, cand.field, cand.value, registry)
    if not bound:
        return RejectReason.binding
    if cand.unit.casefold() != field.unit.casefold():
        return RejectReason.unit_mismatch
    if not any(_has_unit_after(quote, n, field) for n in bound):
        return RejectReason.unit_missing
    return None


def apply_guardrails(
    candidates: list[Candidate], utterances: Mapping[str, str], registry: Registry
) -> GuardrailResult:
    accepted: list[AcceptedValue] = []
    rejected: list[RejectedCandidate] = []
    for cand in candidates:
        reason = _check(cand, utterances, registry)
        if reason is None:
            accepted.append(
                AcceptedValue(cand.field, cand.value, cand.unit, cand.quote, cand.utterance_id)
            )
        else:
            rejected.append(
                RejectedCandidate(cand.field, cand.value, cand.quote, cand.utterance_id, reason)
            )
    return GuardrailResult(accepted, rejected)
