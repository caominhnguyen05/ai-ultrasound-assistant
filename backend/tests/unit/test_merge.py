from datetime import date

from app.ai.guardrails import AcceptedValue
from app.domain.fields import load_registry
from app.domain.merge import merge_accepted
from app.domain.report import Evidence, FieldValue, SectionI, new_report_state


def base_state():
    return new_report_state(
        SectionI(patient_name="A", patient_code="1"), date(2026, 12, 19), load_registry()
    )


def acc(field, value, quote, uid="u1", unit="mm"):
    return AcceptedValue(field, value, unit, quote, uid)


def test_merge_sets_value_unit_original_and_evidence():
    out = merge_accepted(base_state(), [acc("lvidd", 48, "LVIDd, 48mm")], {"u1": 1})
    f = out.fields["lvidd"]
    assert (f.value, f.unit, f.original, f.status, f.source) == (
        48,
        "mm",
        "48",
        "recorded",
        "dictation",
    )
    assert f.evidence == [Evidence(utterance_id="u1", quote="LVIDd, 48mm")]


def test_merge_keeps_decimal_as_spoken():
    out = merge_accepted(base_state(), [acc("lvidd", 48.5, "LVIDd 48,5 mm")], {"u1": 1})
    assert out.fields["lvidd"].original == "48,5"


def test_merge_latest_seq_wins():
    accepted = [acc("lvidd", 50, "LVIDd 50 mm", "u2"), acc("lvidd", 48, "LVIDd 48 mm", "u1")]
    out = merge_accepted(base_state(), accepted, {"u1": 1, "u2": 2})
    assert out.fields["lvidd"].value == 50
    assert out.fields["lvidd"].evidence[0].utterance_id == "u2"


def test_merge_leaves_unmentioned_fields_unrecorded():
    out = merge_accepted(base_state(), [acc("lvidd", 48, "LVIDd 48 mm")], {"u1": 1})
    assert out.fields["lvids"].status == "unrecorded" and out.fields["lvids"].value is None


def test_merge_never_overwrites_manual_field():
    state = base_state()
    state.fields["lvidd"] = FieldValue(value=47, unit="mm", status="recorded", source="manual")
    out = merge_accepted(state, [acc("lvidd", 48, "LVIDd 48 mm")], {"u1": 1})
    assert out.fields["lvidd"].value == 47 and out.fields["lvidd"].source == "manual"


def test_merge_does_not_mutate_input():
    state = base_state()
    merge_accepted(state, [acc("lvidd", 48, "LVIDd 48 mm")], {"u1": 1})
    assert state.fields["lvidd"].status == "unrecorded"
