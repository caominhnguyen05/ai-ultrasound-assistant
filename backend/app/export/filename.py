"""Download filename of an export (D83). The patient code appears only here."""

import re
import unicodedata

from app.domain.report import ReportState

_UNSAFE = re.compile(r"[^A-Za-z0-9-]+")
_MAX_CODE = 40


def _safe_code(code: str) -> str:
    ascii_text = unicodedata.normalize("NFKD", code.replace("đ", "d").replace("Đ", "D"))
    ascii_text = "".join(c for c in ascii_text if not unicodedata.combining(c))
    safe = _UNSAFE.sub("-", ascii_text).strip("-")[:_MAX_CODE].strip("-")
    return safe or "khong-ma"


def export_filename(snapshot: ReportState, version: int) -> str:
    code = _safe_code(snapshot.section_i.patient_code)
    return f"phieu-sieu-am-tim_{code}_{snapshot.exam_date:%Y%m%d}_v{version}.docx"
