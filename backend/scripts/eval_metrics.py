"""Metrics for the S2 evaluation script (S2-AI4): word error rate and field scoring."""

import re
from dataclasses import dataclass, field

from app.domain.report import FieldValue, ReportState

_WORD = re.compile(r"[^\W_]+(?:[.,%/][^\W_]+)*%?", re.UNICODE)


def _words(text: str) -> list[str]:
    return [w.rstrip(".,") for w in _WORD.findall(text.casefold())]


def wer(reference: str, hypothesis: str) -> float:
    """Word-level Levenshtein distance divided by the reference length (case and punctuation
    ignored)."""
    ref, hyp = _words(reference), _words(hypothesis)
    if not ref:
        return 0.0 if not hyp else 1.0
    prev = list(range(len(hyp) + 1))
    for i, r in enumerate(ref, 1):
        cur = [i] + [0] * len(hyp)
        for j, h in enumerate(hyp, 1):
            cur[j] = min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (r != h))
        prev = cur
    return prev[-1] / len(ref)


@dataclass
class CaseScore:
    matched: list[str] = field(default_factory=list)
    missing: list[str] = field(default_factory=list)
    wrong: list[str] = field(default_factory=list)
    unexpected: list[str] = field(default_factory=list)


def _matches(expected: object, f: FieldValue) -> bool:
    if expected == "not_assessed":
        return f.status == "not_assessed"
    if f.status == "not_assessed":
        return False
    if expected is True:
        return True
    if isinstance(expected, int | float) and isinstance(f.value, list):
        return len(f.value) == expected  # conclusions: expected count
    if isinstance(expected, int | float):
        return isinstance(f.value, int | float) and float(f.value) == float(expected)
    if isinstance(expected, list) and isinstance(f.value, list):
        return sorted(f.value) == sorted(expected)  # option sets are unordered
    return f.value == expected


def score_case(expected: dict, state: ReportState) -> CaseScore:
    """Compare the rebuilt report with expected.json: a number, an option code or list of
    codes, "not_assessed", true (any recorded value) or, for conclusions, a count."""
    score = CaseScore()
    for key, want in expected.items():
        f = state.fields.get(key) or FieldValue()
        if f.status == "unrecorded":
            score.missing.append(key)
        elif _matches(want, f):
            score.matched.append(key)
        else:
            score.wrong.append(key)
    score.unexpected = [
        k
        for k, f in state.fields.items()
        if k not in expected and f.source == "dictation" and f.status != "unrecorded"
    ]
    return score
