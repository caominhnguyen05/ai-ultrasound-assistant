from datetime import date

import pytest

from app.domain.report import ReportState, SectionI
from app.export.filename import export_filename


def snapshot(code: str) -> ReportState:
    return ReportState(
        section_i=SectionI(patient_name="Synthetic", patient_code=code),
        exam_date=date(2026, 12, 21),
        fields={},
    )


@pytest.mark.parametrize(
    ("code", "expected"),
    [
        ("QA-S3-001", "phieu-sieu-am-tim_QA-S3-001_20261221_v7.docx"),
        ("Mã/Đặc biệt 01", "phieu-sieu-am-tim_Ma-Dac-biet-01_20261221_v7.docx"),
        ("   ", "phieu-sieu-am-tim_khong-ma_20261221_v7.docx"),
        ("--", "phieu-sieu-am-tim_khong-ma_20261221_v7.docx"),
        ("A" * 60, f"phieu-sieu-am-tim_{'A' * 40}_20261221_v7.docx"),
    ],
)
def test_export_filename(code, expected):
    assert export_filename(snapshot(code), 7) == expected
