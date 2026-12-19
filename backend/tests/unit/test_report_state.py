from datetime import date

import pytest
from pydantic import ValidationError

from app.domain.fields import load_registry
from app.domain.report import SectionI, new_report_state


def test_new_report_state_has_all_registry_fields_unrecorded():
    reg = load_registry()
    state = new_report_state(SectionI(patient_name="A", patient_code="1"), date(2026, 12, 19), reg)
    assert list(state.fields) == reg.keys()
    assert all(f.status == "unrecorded" and f.value is None for f in state.fields.values())
    assert state.exam_date == date(2026, 12, 19)


def test_section_i_requires_name_and_code():
    with pytest.raises(ValidationError):
        SectionI(patient_name="A")  # type: ignore[call-arg]
    with pytest.raises(ValidationError):
        SectionI(patient_code="1")  # type: ignore[call-arg]
