"""Accent- and case-insensitive keys for the history search (D86)."""

import unicodedata

_SEPARATOR = "\n"


def _normalise(text: str) -> str:
    decomposed = unicodedata.normalize("NFKD", text.replace("đ", "d").replace("Đ", "d"))
    stripped = "".join(c for c in decomposed if not unicodedata.combining(c))
    return " ".join(stripped.casefold().split())


def search_key(patient_name: str, patient_code: str) -> str:
    """Stored in `sessions.search_key`; the separator keeps a term from matching across fields."""
    return _normalise(patient_name) + _SEPARATOR + _normalise(patient_code)


def search_term(q: str) -> str:
    return _normalise(q)
