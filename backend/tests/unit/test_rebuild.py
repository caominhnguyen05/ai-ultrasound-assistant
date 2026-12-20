from datetime import date

from app.ai.guardrails import AcceptedValue, RejectedCandidate, RejectReason
from app.domain.fields import load_registry
from app.domain.merge import rebuild_report
from app.domain.report import Evidence, FieldValue, SectionI, new_report_state
from app.domain.utterance_result import UtteranceResult


def base_state():
    return new_report_state(
        SectionI(patient_name="A", patient_code="1"), date(2026, 12, 20), load_registry()
    )


def acc(field, value, quote, uid="u1", unit="mm"):
    return AcceptedValue(field, value, unit, quote, uid)


def rej(field, value, quote, uid):
    return RejectedCandidate(field, value, quote, uid, RejectReason.binding)


def res(uid, seq, text, accepted=(), rejected=()):
    return UtteranceResult(uid, seq, text, list(accepted), list(rejected))


def test_rebuild_sets_value_unit_original_and_evidence():
    out = rebuild_report(
        base_state(), [res("u1", 1, "LVIDd, 48mm", [acc("lvidd", 48, "LVIDd, 48mm")])]
    )
    f = out.fields["lvidd"]
    assert (f.value, f.unit, f.original, f.status, f.source) == (
        48,
        "mm",
        "48",
        "recorded",
        "dictation",
    )
    assert f.evidence == [Evidence(utterance_id="u1", quote="LVIDd, 48mm")]


def test_rebuild_keeps_decimal_as_spoken():
    out = rebuild_report(
        base_state(), [res("u1", 1, "LVIDd 48,5 mm", [acc("lvidd", 48.5, "LVIDd 48,5 mm")])]
    )
    assert out.fields["lvidd"].original == "48,5"


def test_rebuild_latest_seq_wins_whatever_the_order():
    results = [
        res("u2", 2, "LVIDd 50 mm", [acc("lvidd", 50, "LVIDd 50 mm", "u2")]),
        res("u1", 1, "LVIDd 48 mm", [acc("lvidd", 48, "LVIDd 48 mm", "u1")]),
    ]
    f = rebuild_report(base_state(), results).fields["lvidd"]
    assert f.value == 50 and f.evidence[0].utterance_id == "u2"


def test_rebuild_same_seq_later_quote_wins():
    text = "EF 60%, à nhầm, EF 58%"
    r = res(
        "u1", 1, text, [acc("lvef", 58, "EF 58%", unit="%"), acc("lvef", 60, "EF 60%", unit="%")]
    )
    assert rebuild_report(base_state(), [r]).fields["lvef"].value == 58


def test_rebuild_older_value_kept_when_newer_utterance_does_not_mention_field():
    results = [
        res("u1", 1, "EF 60%", [acc("lvef", 60, "EF 60%", unit="%")]),
        res("u2", 2, "LVIDd 48 mm", [acc("lvidd", 48, "LVIDd 48 mm", "u2")]),
    ]
    out = rebuild_report(base_state(), results)
    assert out.fields["lvef"].value == 60 and out.fields["lvidd"].value == 48


def test_rebuild_leaves_unmentioned_fields_unrecorded():
    out = rebuild_report(
        base_state(), [res("u1", 1, "LVIDd 48 mm", [acc("lvidd", 48, "LVIDd 48 mm")])]
    )
    assert out.fields["lvids"].status == "unrecorded" and out.fields["lvids"].value is None


def test_rebuild_resets_dictated_field_without_supporting_result():
    first = rebuild_report(
        base_state(), [res("u1", 1, "LVIDd 48 mm", [acc("lvidd", 48, "LVIDd 48 mm")])]
    )
    assert rebuild_report(first, []).fields["lvidd"].status == "unrecorded"


def test_rebuild_never_touches_manual_field():
    state = base_state()
    state.fields["lvidd"] = FieldValue(value=47, unit="mm", status="recorded", source="manual")
    out = rebuild_report(state, [res("u1", 1, "LVIDd 48 mm", [acc("lvidd", 48, "LVIDd 48 mm")])])
    assert out.fields["lvidd"].value == 47 and out.fields["lvidd"].source == "manual"
    assert rebuild_report(state, []).fields["lvidd"].value == 47


def test_rebuild_does_not_mutate_input():
    state = base_state()
    rebuild_report(state, [res("u1", 1, "LVIDd 48 mm", [acc("lvidd", 48, "LVIDd 48 mm")])])
    assert state.fields["lvidd"].status == "unrecorded"


def test_rebuild_warns_when_a_newer_value_was_rejected():
    results = [
        res("u1", 1, "LVIDs 32 mm", [acc("lvids", 32, "LVIDs 32 mm")]),
        res("u2", 2, "LVIDx 30 mm", [], [rej("lvids", 30, "LVIDx 30 mm", "u2")]),
    ]
    f = rebuild_report(base_state(), results).fields["lvids"]
    assert f.value == 32 and f.warnings == ["newer_value_rejected"]


def test_rebuild_no_warning_when_the_rejected_value_is_older():
    results = [
        res("u1", 1, "LVIDx 30 mm", [], [rej("lvids", 30, "LVIDx 30 mm", "u1")]),
        res("u2", 2, "LVIDs 32 mm", [acc("lvids", 32, "LVIDs 32 mm", "u2")]),
    ]
    assert rebuild_report(base_state(), results).fields["lvids"].warnings == []


def test_rebuild_clears_warning_once_the_newer_rejection_is_gone():
    first = rebuild_report(
        base_state(),
        [
            res("u1", 1, "LVIDs 32 mm", [acc("lvids", 32, "LVIDs 32 mm")]),
            res("u2", 2, "LVIDx 30 mm", [], [rej("lvids", 30, "LVIDx 30 mm", "u2")]),
        ],
    )
    second = rebuild_report(first, [res("u1", 1, "LVIDs 32 mm", [acc("lvids", 32, "LVIDs 32 mm")])])
    assert second.fields["lvids"].warnings == []


LONG = "EF 60%, à nhầm, EF 58%"


def test_rebuild_long_shared_quote_later_number_wins_in_either_order():
    a58 = acc("lvef", 58, LONG, unit="%")
    a60 = acc("lvef", 60, LONG, unit="%")
    for order in ([a58, a60], [a60, a58]):
        assert rebuild_report(base_state(), [res("u1", 1, LONG, order)]).fields["lvef"].value == 58


def test_rebuild_repeated_quote_uses_its_last_occurrence():
    text = "EF 60%, à không, EF 58%, à đúng rồi EF 60%"
    r = res(
        "u1", 1, text, [acc("lvef", 60, "EF 60%", unit="%"), acc("lvef", 58, "EF 58%", unit="%")]
    )
    assert rebuild_report(base_state(), [r]).fields["lvef"].value == 60
