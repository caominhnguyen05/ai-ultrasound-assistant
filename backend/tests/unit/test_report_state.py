from datetime import date

import pytest
from pydantic import ValidationError

from app.domain.fields import load_registry
from app.domain.report import FieldValue, SectionI, new_report_state


def test_new_report_state_ticks_method_by_default():
    reg = load_registry()
    state = new_report_state(SectionI(patient_name="A", patient_code="1"), date(2026, 12, 19), reg)
    assert list(state.fields) == reg.keys()
    method = state.fields["method"]
    assert (method.value, method.status, method.source) == ("transthoracic", "recorded", "default")
    others = [f for k, f in state.fields.items() if k != "method"]
    assert all(f.status == "unrecorded" and f.value is None for f in others)
    assert state.exam_date == date(2026, 12, 19)


def test_field_value_round_trips_options_and_detail():
    field = FieldValue(value=["regurgitation"], detail="nhẹ", status="recorded")
    again = FieldValue.model_validate_json(field.model_dump_json())
    assert (again.value, again.detail) == (["regurgitation"], "nhẹ")
    assert FieldValue.model_validate_json(FieldValue(value=48.0).model_dump_json()).value == 48.0


def test_section_i_requires_name_and_code():
    with pytest.raises(ValidationError):
        SectionI(patient_name="A")  # type: ignore[call-arg]
    with pytest.raises(ValidationError):
        SectionI(patient_code="1")  # type: ignore[call-arg]
