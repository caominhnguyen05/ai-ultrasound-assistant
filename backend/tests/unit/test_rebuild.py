from datetime import date

from app.ai.guardrails import AcceptedValue, RejectedCandidate, RejectReason
from app.domain.fields import load_registry
from app.domain.merge import EARLIER_DIFFERS, rebuild_report
from app.domain.report import Evidence, FieldValue, SectionI, new_report_state
from app.domain.utterance_result import UtteranceResult

REG = load_registry()


def rebuild(state, results):
    return rebuild_report(state, results, REG)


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
    out = rebuild(base_state(), [res("u1", 1, "LVIDd, 48mm", [acc("lvidd", 48, "LVIDd, 48mm")])])
    f = out.fields["lvidd"]
    assert (f.value, f.unit, f.original, f.status, f.source) == (
        48,
        "mm",
        None,
        "recorded",
        "dictation",
    )
    assert f.evidence == [Evidence(utterance_id="u1", quote="LVIDd, 48mm")]


def test_rebuild_original_only_when_converted():
    out = rebuild(
        base_state(), [res("u1", 1, "LVIDd 48,5 mm", [acc("lvidd", 48.5, "LVIDd 48,5 mm")])]
    )
    assert out.fields["lvidd"].original is None


def test_rebuild_converted_value_keeps_original():
    item = AcceptedValue("lvidd", 48.0, "mm", "LVIDd 4,8 cm", "u1", original="4,8 cm")
    f = rebuild(base_state(), [res("u1", 1, "LVIDd 4,8 cm", [item])]).fields["lvidd"]
    assert (f.value, f.unit, f.original) == (48.0, "mm", "4,8 cm")


def test_rebuild_latest_seq_wins_whatever_the_order():
    results = [
        res("u2", 2, "LVIDd 50 mm", [acc("lvidd", 50, "LVIDd 50 mm", "u2")]),
        res("u1", 1, "LVIDd 48 mm", [acc("lvidd", 48, "LVIDd 48 mm", "u1")]),
    ]
    f = rebuild(base_state(), results).fields["lvidd"]
    assert f.value == 50 and f.evidence[0].utterance_id == "u2"


def test_rebuild_same_seq_later_quote_wins():
    text = "EF 60%, à nhầm, EF 58%"
    r = res(
        "u1", 1, text, [acc("lvef", 58, "EF 58%", unit="%"), acc("lvef", 60, "EF 60%", unit="%")]
    )
    assert rebuild(base_state(), [r]).fields["lvef"].value == 58


def test_rebuild_older_value_kept_when_newer_utterance_does_not_mention_field():
    results = [
        res("u1", 1, "EF 60%", [acc("lvef", 60, "EF 60%", unit="%")]),
        res("u2", 2, "LVIDd 48 mm", [acc("lvidd", 48, "LVIDd 48 mm", "u2")]),
    ]
    out = rebuild(base_state(), results)
    assert out.fields["lvef"].value == 60 and out.fields["lvidd"].value == 48


def test_rebuild_leaves_unmentioned_fields_unrecorded():
    out = rebuild(base_state(), [res("u1", 1, "LVIDd 48 mm", [acc("lvidd", 48, "LVIDd 48 mm")])])
    assert out.fields["lvids"].status == "unrecorded" and out.fields["lvids"].value is None


def test_rebuild_resets_dictated_field_without_supporting_result():
    first = rebuild(base_state(), [res("u1", 1, "LVIDd 48 mm", [acc("lvidd", 48, "LVIDd 48 mm")])])
    assert rebuild(first, []).fields["lvidd"].status == "unrecorded"


def test_rebuild_never_touches_manual_field():
    state = base_state()
    state.fields["lvidd"] = FieldValue(value=47, unit="mm", status="recorded", source="manual")
    out = rebuild(state, [res("u1", 1, "LVIDd 48 mm", [acc("lvidd", 48, "LVIDd 48 mm")])])
    assert out.fields["lvidd"].value == 47 and out.fields["lvidd"].source == "manual"
    assert rebuild(state, []).fields["lvidd"].value == 47


def test_rebuild_does_not_mutate_input():
    state = base_state()
    rebuild(state, [res("u1", 1, "LVIDd 48 mm", [acc("lvidd", 48, "LVIDd 48 mm")])])
    assert state.fields["lvidd"].status == "unrecorded"


def test_rebuild_warns_when_a_newer_value_was_rejected():
    results = [
        res("u1", 1, "LVIDs 32 mm", [acc("lvids", 32, "LVIDs 32 mm")]),
        res("u2", 2, "LVIDx 30 mm", [], [rej("lvids", 30, "LVIDx 30 mm", "u2")]),
    ]
    f = rebuild(base_state(), results).fields["lvids"]
    assert f.value == 32 and f.warnings == ["newer_value_rejected"]


def test_rebuild_no_warning_when_the_rejected_value_is_older():
    results = [
        res("u1", 1, "LVIDx 30 mm", [], [rej("lvids", 30, "LVIDx 30 mm", "u1")]),
        res("u2", 2, "LVIDs 32 mm", [acc("lvids", 32, "LVIDs 32 mm", "u2")]),
    ]
    assert rebuild(base_state(), results).fields["lvids"].warnings == []


def test_rebuild_clears_warning_once_the_newer_rejection_is_gone():
    first = rebuild(
        base_state(),
        [
            res("u1", 1, "LVIDs 32 mm", [acc("lvids", 32, "LVIDs 32 mm")]),
            res("u2", 2, "LVIDx 30 mm", [], [rej("lvids", 30, "LVIDx 30 mm", "u2")]),
        ],
    )
    second = rebuild(first, [res("u1", 1, "LVIDs 32 mm", [acc("lvids", 32, "LVIDs 32 mm")])])
    assert second.fields["lvids"].warnings == []


LONG = "EF 60%, à nhầm, EF 58%"


def test_rebuild_long_shared_quote_later_number_wins_in_either_order():
    a58 = acc("lvef", 58, LONG, unit="%")
    a60 = acc("lvef", 60, LONG, unit="%")
    for order in ([a58, a60], [a60, a58]):
        assert rebuild(base_state(), [res("u1", 1, LONG, order)]).fields["lvef"].value == 58


def test_rebuild_repeated_quote_uses_its_last_occurrence():
    text = "EF 60%, à không, EF 58%, à đúng rồi EF 60%"
    r = res(
        "u1", 1, text, [acc("lvef", 60, "EF 60%", unit="%"), acc("lvef", 58, "EF 58%", unit="%")]
    )
    assert rebuild(base_state(), [r]).fields["lvef"].value == 60


def opt(field, value, quote, uid="u1", detail=None, status="recorded"):
    return AcceptedValue(field, value, None, quote, uid, status=status, detail=detail)


def test_rebuild_set_candidates_in_one_utterance_are_united():
    text = "Van hai lá hở nhẹ. Van hai lá hẹp vừa."
    items = [
        opt("mitral_valve", ["regurgitation"], "Van hai lá hở nhẹ", detail="nhẹ"),
        opt("mitral_valve", ["stenosis"], "Van hai lá hẹp vừa", detail="vừa"),
    ]
    f = rebuild(base_state(), [res("u1", 1, text, items)]).fields["mitral_valve"]
    assert (f.value, f.detail, f.status) == (["regurgitation", "stenosis"], "nhẹ; vừa", "recorded")
    assert [e.quote for e in f.evidence] == ["Van hai lá hở nhẹ", "Van hai lá hẹp vừa"]


def test_rebuild_set_from_later_utterance_replaces():
    results = [
        res("u1", 1, "Van hai lá hở nhẹ.", [opt("mitral_valve", ["regurgitation"], "hở nhẹ")]),
        res(
            "u2",
            2,
            "Van hai lá bình thường.",
            [opt("mitral_valve", ["normal"], "bình thường", "u2")],
        ),
    ]
    assert rebuild(base_state(), results).fields["mitral_valve"].value == ["normal"]


def test_rebuild_enum_disagreement_in_one_utterance_is_uncertain():
    text = "van ba lá hở vừa, van ĐMP bình thường"
    items = [
        opt("tricuspid_pulmonary_valve", "abnormal", "van ba lá hở vừa", detail="hở vừa"),
        opt("tricuspid_pulmonary_valve", "normal", "van ĐMP bình thường"),
    ]
    f = rebuild(base_state(), [res("u1", 1, text, items)]).fields["tricuspid_pulmonary_valve"]
    assert (f.value, f.status, f.detail) == ("normal", "uncertain", "hở vừa")
    assert len(f.evidence) == 2


def test_rebuild_enum_agreement_in_one_utterance_stays_recorded():
    text = "chất lượng hình ảnh trung bình, trung bình"
    items = [opt("image_quality", "fair", "chất lượng hình ảnh trung bình"),
             opt("image_quality", "fair", "trung bình")]  # fmt: skip
    f = rebuild(base_state(), [res("u1", 1, text, items)]).fields["image_quality"]
    assert (f.value, f.status) == ("fair", "recorded")


def test_rebuild_conclusions_accumulate_across_utterances():
    results = [
        res("u1", 1, "Kết luận: A", [opt("conclusions", "A", "Kết luận: A")]),
        res("u2", 2, "B", [opt("conclusions", "B", "B", "u2")]),
        res("u3", 3, "a ", [opt("conclusions", "a", "a", "u3")]),
    ]
    f = rebuild(base_state(), results).fields["conclusions"]
    assert (f.value, f.status, f.source) == (["A", "B"], "recorded", "dictation")
    assert [e.utterance_id for e in f.evidence] == ["u1", "u2"]


def test_rebuild_conclusions_in_spoken_order_within_utterance():
    text = "Kết luận: giãn thất trái. Hở van hai lá nhẹ."
    items = [opt("conclusions", "Hở van hai lá nhẹ", "Hở van hai lá nhẹ"),
             opt("conclusions", "Giãn thất trái", "giãn thất trái")]  # fmt: skip
    f = rebuild(base_state(), [res("u1", 1, text, items)]).fields["conclusions"]
    assert f.value == ["Giãn thất trái", "Hở van hai lá nhẹ"]


def test_rebuild_marks_earlier_differing_value():
    results = [
        res("u1", 1, "EF 60%", [acc("lvef", 60, "EF 60%", "u1", "%")]),
        res("u2", 2, "EF 62%", [acc("lvef", 62, "EF 62%", "u2", "%")]),
    ]
    f = rebuild(base_state(), results).fields["lvef"]
    assert f.value == 62 and f.warnings == [EARLIER_DIFFERS]


def test_rebuild_same_value_twice_has_no_warning():
    results = [
        res("u1", 1, "EF 60%", [acc("lvef", 60, "EF 60%", "u1", "%")]),
        res("u2", 2, "EF 60%", [acc("lvef", 60, "EF 60%", "u2", "%")]),
    ]
    assert rebuild(base_state(), results).fields["lvef"].warnings == []


def test_rebuild_range_warning():
    f = rebuild(base_state(), [res("u1", 1, "EF 3%", [acc("lvef", 3, "EF 3%", unit="%")])])
    assert f.fields["lvef"].warnings == ["range"]


def _fs_case(fs):
    text = f"LVIDd 50 mm, LVIDs 30 mm, FS {fs}%"
    items = [acc("lvidd", 50, "LVIDd 50 mm"), acc("lvids", 30, "LVIDs 30 mm"),
             acc("fs", fs, f"FS {fs}%", unit="%")]  # fmt: skip
    return rebuild(base_state(), [res("u1", 1, text, items)]).fields["fs"]


def test_rebuild_fs_mismatch():
    assert _fs_case(25).warnings == ["fs_mismatch"]
    assert _fs_case(38).warnings == []


def test_rebuild_adds_field_missing_from_old_state():
    state = base_state()
    state.fields = {k: v for k, v in state.fields.items() if k in ("lvidd", "lvids", "lvef")}
    text = "Nhịp tim 70 lần/phút"
    out = rebuild(state, [res("u1", 1, text, [acc("heart_rate", 70, text, unit="lần/phút")])])
    assert out.fields["heart_rate"].value == 70


def test_rebuild_not_assessed():
    item = opt("pericardium_other", None, "màng ngoài tim không đánh giá", status="not_assessed")
    f = rebuild(base_state(), [res("u1", 1, "Màng ngoài tim không đánh giá.", [item])])
    field = f.fields["pericardium_other"]
    assert (field.value, field.status, field.source) == (None, "not_assessed", "dictation")


def test_rebuild_keeps_uncertain_status_and_warnings():
    item = AcceptedValue("lvidd", 48, "mm", "LVIDd 48", "u1", status="uncertain",
                         warnings=("unit_missing",))  # fmt: skip
    f = rebuild(base_state(), [res("u1", 1, "LVIDd 48", [item])]).fields["lvidd"]
    assert (f.status, f.warnings) == ("uncertain", ["unit_missing"])


def test_rebuild_leaves_default_method():
    item = opt("method", "transthoracic", "siêu âm tim qua thành ngực")
    f = rebuild(base_state(), [res("u1", 1, "Siêu âm tim qua thành ngực", [item])])
    assert f.fields["method"].source == "default"


def test_rejection_in_the_same_utterance_flags_the_field():
    # D64 extended (user decision 2026-12-20): "van ba lá hở vừa" rejected, "van ĐMP bình
    # thường" accepted in the same utterance -> the row shows a warning, not a silent "normal"
    text = "Van ba lá hở vừa, van động mạch phổi bình thường."
    item = opt("tricuspid_pulmonary_valve", "normal", "van động mạch phổi bình thường")
    bad = RejectedCandidate(
        "tricuspid_pulmonary_valve", ["regurgitation"], "Van ba lá hở vừa", "u1",
        RejectReason.option_invalid,
    )  # fmt: skip
    f = rebuild(base_state(), [res("u1", 1, text, [item], [bad])]).fields
    assert f["tricuspid_pulmonary_valve"].warnings == ["newer_value_rejected"]


def _na(field, quote, uid):
    return AcceptedValue(field, None, None, quote, uid, status="not_assessed")


def test_not_assessed_never_replaces_a_dictated_value():
    # user rule 2026-12-20: if the report already has a value, "not assessed" does nothing
    results = [
        res("u3", 3, "LVIDd 46,5 mm", [acc("lvidd", 46.5, "LVIDd 46,5 mm", "u3")]),
        res("u5", 5, "không có chỉ số nào", [_na("lvidd", "không có chỉ số nào", "u5")]),
    ]
    f = rebuild(base_state(), results).fields["lvidd"]
    assert (f.value, f.status, f.warnings) == (46.5, "recorded", [])
    assert [e.utterance_id for e in f.evidence] == ["u3"]


def test_not_assessed_does_not_replace_an_uncertain_value_or_an_option():
    results = [
        res("u1", 1, "LVIDd 48", [AcceptedValue("lvidd", 48, "mm", "LVIDd 48", "u1",
                                                status="uncertain", warnings=("unit_missing",))]),
        res("u2", 2, "Màng ngoài tim bình thường",
            [opt("pericardium_other", "no_abnormality", "bình thường")]),
        res("u3", 3, "không đánh giá", [_na("lvidd", "không đánh giá", "u3"),
                                        _na("pericardium_other", "không đánh giá", "u3")]),
    ]  # fmt: skip
    f = rebuild(base_state(), results).fields
    assert (f["lvidd"].status, f["lvidd"].value) == ("uncertain", 48)
    assert (f["pericardium_other"].status, f["pericardium_other"].value) == (
        "recorded",
        "no_abnormality",
    )


def test_not_assessed_still_applies_when_the_field_has_no_value():
    results = [
        res(
            "u1",
            1,
            "Màng ngoài tim không đánh giá",
            [_na("pericardium_other", "không đánh giá", "u1")],
        )
    ]
    f = rebuild(base_state(), results).fields["pericardium_other"]
    assert (f.status, f.value, f.source) == ("not_assessed", None, "dictation")


def test_value_after_not_assessed_wins():
    results = [
        res("u1", 1, "không đánh giá", [_na("lvidd", "không đánh giá", "u1")]),
        res("u2", 2, "LVIDd 50 mm", [acc("lvidd", 50, "LVIDd 50 mm", "u2")]),
    ]
    f = rebuild(base_state(), results).fields["lvidd"]
    assert (f.status, f.value, f.warnings) == ("recorded", 50, [])
