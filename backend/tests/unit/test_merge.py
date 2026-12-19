from datetime import date

from app.ai.guardrails import AcceptedValue, RejectedCandidate, RejectReason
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


def rej(field, value, quote, uid):
    return RejectedCandidate(field, value, quote, uid, RejectReason.binding)


def test_warns_when_a_newer_value_for_the_field_was_rejected():
    out = merge_accepted(
        base_state(),
        [acc("lvids", 32, "LVIDs 32 mm", "u1")],
        {"u1": 1, "u2": 2},
        [rej("lvids", 30, "LVIDx 30 mm", "u2")],
    )
    f = out.fields["lvids"]
    assert f.value == 32 and f.warnings == ["newer_value_rejected"]


def test_no_warning_when_the_rejected_value_is_older():
    out = merge_accepted(
        base_state(),
        [acc("lvids", 32, "LVIDs 32 mm", "u2")],
        {"u1": 1, "u2": 2},
        [rej("lvids", 30, "LVIDx 30 mm", "u1")],
    )
    assert out.fields["lvids"].warnings == []


def test_warning_cleared_when_a_later_run_has_no_newer_rejection():
    first = merge_accepted(
        base_state(),
        [acc("lvids", 32, "LVIDs 32 mm", "u1")],
        {"u1": 1, "u2": 2},
        [rej("lvids", 30, "LVIDx 30 mm", "u2")],
    )
    second = merge_accepted(first, [acc("lvids", 30, "LVIDs 30 mm", "u2")], {"u1": 1, "u2": 2}, [])
    assert second.fields["lvids"].value == 30 and second.fields["lvids"].warnings == []
    third = merge_accepted(first, [acc("lvids", 32, "LVIDs 32 mm", "u1")], {"u1": 1, "u2": 2}, [])
    assert third.fields["lvids"].warnings == []


def test_warning_ignores_other_fields_and_manual_fields():
    state = base_state()
    state.fields["lvidd"] = FieldValue(value=47, unit="mm", status="recorded", source="manual")
    out = merge_accepted(
        state,
        [acc("lvids", 32, "LVIDs 32 mm", "u1")],
        {"u1": 1, "u2": 2},
        [rej("lvidd", 50, "LVID-X 50 mm", "u2"), rej("lvef", 60, "EF 60", "u2")],
    )
    assert out.fields["lvidd"].warnings == [] and out.fields["lvids"].warnings == []
    assert out.fields["lvef"].warnings == []
