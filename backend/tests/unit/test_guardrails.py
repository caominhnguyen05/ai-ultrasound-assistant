import pytest

from app.ai.extract.base import Candidate
from app.ai.guardrails import RejectReason, apply_guardrails
from app.domain.fields import load_registry

REG = load_registry()
T = "LVIDd 48 mm, LVIDs 32 mm, EF 62%"


NUMBER_FIELDS = {f.key for f in REG.all() if f.type == "number"}


def c(field, value, quote, unit=None, uid="u1", options=(), text=None):
    if unit is None and field in NUMBER_FIELDS:
        unit = REG.get(field).unit
    return Candidate(
        field=field,
        value=value,
        unit=unit,
        options=list(options),
        text=text,
        quote=quote,
        utterance_id=uid,
    )


def uncertain(cand, text=T):
    res = run([cand], text)
    assert not res.rejected and len(res.accepted) == 1
    assert res.accepted[0].status == "uncertain"
    return res.accepted[0]


def run(cands, text=T):
    return apply_guardrails(cands, {"u1": text}, REG)


def reason(cand, text=T):
    res = run([cand], text)
    assert not res.accepted
    return res.rejected[0].reason


def test_accepts_correct_bindings():
    res = run(
        [c("lvidd", 48, "LVIDd 48 mm"), c("lvids", 32, "LVIDs 32 mm"), c("lvef", 62, "EF 62%")]
    )
    assert len(res.accepted) == 3 and not res.rejected


def test_rejects_lvids_48():
    assert reason(c("lvids", 48, "LVIDd 48 mm, LVIDs 32 mm")) == RejectReason.binding


def test_accepts_lvids_32():
    assert len(run([c("lvids", 32, "LVIDd 48 mm, LVIDs 32 mm")]).accepted) == 1


def test_rejects_lvidd_with_value_of_lvids():
    assert reason(c("lvidd", 32, "LVIDd 48 mm, LVIDs 32 mm")) == RejectReason.binding


def test_rejects_invented_quote():
    assert reason(c("lvidd", 50, "LVIDd 50 mm")) == RejectReason.quote_not_found


def test_rejects_value_not_in_quote():
    assert reason(c("lvidd", 49, "LVIDd 48 mm")) == RejectReason.value_mismatch


def test_whisper_uppercase_with_commas():
    text = "Cách số như sau, LVIDD, 48mm, LVIDS, 32mm, EF, 62%,"
    res = run([c("lvidd", 48, "LVIDD, 48mm"), c("lvids", 32, "LVIDS, 32mm")], text)
    assert [a.field for a in res.accepted] == ["lvidd", "lvids"]


def test_missing_unit_is_uncertain():
    item = uncertain(c("lvidd", 48, "LVIDd 48"), "LVIDd 48, LVIDs 32")
    assert (item.value, item.unit, item.warnings) == (48, "mm", ("unit_missing",))


def test_wrong_unit_rejected():
    assert reason(c("lvef", 62, "EF 62%", unit="mm")) == RejectReason.unit_mismatch


def test_cm_converted_to_mm_keeps_original():
    item = run([c("lvidd", 4.8, "LVIDd 4,8 cm", unit="cm")], "LVIDd 4,8 cm").accepted[0]
    assert (item.value, item.unit, item.original, item.status) == (48.0, "mm", "4,8 cm", "recorded")


def test_unit_glued_to_number():
    item = run([c("lvidd", 4.8, "LVIDd 4,8cm", unit="cm")], "LVIDd 4,8cm").accepted[0]
    assert (item.value, item.unit, item.original) == (48.0, "mm", "4,8 cm")


def test_unit_given_as_spoken_word_accepted():
    text = "EF 62 phần trăm"
    item = run([c("lvef", 62, text, unit="phần trăm")], text).accepted[0]
    assert (item.value, item.unit, item.status, item.original) == (62, "%", "recorded", None)


def test_respectively_list_is_uncertain():
    text = "LVIDd và LVIDs lần lượt 48 và 32 mm"
    res = run([c("lvidd", 48, text), c("lvids", 32, text)], text)
    assert not res.rejected
    assert [(a.status, a.warnings[0]) for a in res.accepted] == [
        ("uncertain", "binding_unverified"),
        ("uncertain", "binding_unverified"),
    ]


def test_number_without_field_name_is_uncertain():
    text = "Chỉ số Ế là 55%."
    item = uncertain(c("lvef", 55, "Chỉ số Ế là 55%"), text)
    assert (item.value, item.warnings) == (55, ("binding_unverified",))


def test_form_label_binds_number():
    text = "Nhịp tim 78 lần/phút."
    item = run([c("heart_rate", 78, "Nhịp tim 78 lần/phút")], text).accepted[0]
    assert (item.value, item.unit, item.status) == (78, "lần/phút", "recorded")


def test_number_field_with_options_is_schema():
    assert reason(c("lvef", 62, "EF 62%", options=["normal"])) == RejectReason.schema
    assert reason(c("lvef", None, "EF 62%")) == RejectReason.schema


QUALITY = "Chất lượng hình ảnh trung bình."


def test_enum_option_accepted():
    item = run([c("image_quality", None, "chất lượng hình ảnh trung bình", options=["fair"])],
               QUALITY).accepted[0]  # fmt: skip
    assert (item.value, item.status, item.unit) == ("fair", "recorded", None)


def test_option_from_other_field_rejected():
    cand = c("image_quality", None, "chất lượng hình ảnh trung bình", options=["regurgitation"])
    assert reason(cand, QUALITY) == RejectReason.option_invalid


def test_enum_needs_exactly_one_option():
    quote = "chất lượng hình ảnh trung bình"
    assert reason(c("image_quality", None, quote, options=["good", "fair"]), QUALITY) == (
        RejectReason.option_invalid
    )
    assert reason(c("image_quality", None, quote), QUALITY) == RejectReason.option_invalid


def test_set_options_deduplicated():
    text = "Van hai lá hở và hẹp, hở nhẹ."
    cand = c("mitral_valve", None, text, options=["regurgitation", "stenosis", "regurgitation"])
    assert run([cand], text).accepted[0].value == ["regurgitation", "stenosis"]


def test_empty_set_rejected():
    text = "Van hai lá hở nhẹ."
    assert reason(c("mitral_valve", None, text), text) == RejectReason.option_invalid


def test_detail_taken_verbatim_from_utterance():
    text = "Van hai lá  Hở NHẸ."
    cand = c("mitral_valve", None, "van hai lá hở nhẹ", options=["regurgitation"], text="hở nhẹ")
    item = run([cand], text).accepted[0]
    assert (item.value, item.detail) == (["regurgitation"], "Hở NHẸ")


def test_text_ignored_without_detail_label():
    text = "Chức năng co bóp thất trái giảm nhẹ."
    cand = c("lv_contractility", None, text, options=["mild"], text="giảm nhẹ")
    item = run([cand], text).accepted[0]
    assert (item.value, item.detail) == ("mild", None)


def test_text_not_in_quote_rejected():
    text = "Van hai lá hở nhẹ."
    cand = c("mitral_valve", None, "van hai lá hở nhẹ", options=["regurgitation"], text="hở vừa")
    assert reason(cand, text) == RejectReason.text_not_in_quote


def test_text_field_stored_verbatim():
    text = "Giảm vận động nhẹ vùng thành dưới."
    cand = c("lv_regional_function", None, text, text="giảm vận động nhẹ vùng thành dưới")
    assert run([cand], text).accepted[0].value == "Giảm vận động nhẹ vùng thành dưới"


def test_conclusion_capitalized_first_letter():
    text = "kết luận: giãn nhẹ thất trái"
    cand = c("conclusions", None, text, text="giãn nhẹ thất trái")
    assert run([cand], text).accepted[0].value == "Giãn nhẹ thất trái"


def test_text_field_without_text_rejected():
    text = "Giảm vận động nhẹ vùng thành dưới."
    assert reason(c("lv_regional_function", None, text), text) == RejectReason.schema
    assert reason(c("conclusions", None, text, text="  "), text) == RejectReason.schema


def test_accepts_decimal_comma():
    assert len(run([c("lvidd", 48.5, "LVIDd 48,5 mm")], "LVIDd 48,5 mm").accepted) == 1


def test_unknown_field_and_unknown_utterance():
    assert reason(c("nope", 1, "x")) == RejectReason.schema
    assert reason(c("lvidd", 48, "LVIDd 48 mm", uid="zzz")) == RejectReason.schema


def test_each_rejection_listed_individually_and_order_kept():
    res = run(
        [
            c("lvidd", 48, "LVIDd 48 mm"),
            c("lvids", 48, "LVIDd 48 mm, LVIDs 32 mm"),
            c("lvef", 99, "EF 99%"),
            c("lvef", 62, "EF 62%"),
        ]
    )
    assert [a.value for a in res.accepted] == [48, 62]
    assert [r.reason for r in res.rejected] == [RejectReason.binding, RejectReason.quote_not_found]
    assert [r.field for r in res.rejected] == ["lvids", "lvef"]


def test_empty_input():
    res = run([])
    assert res.accepted == [] and res.rejected == []


STUCK = "LVIDD48mm, LVIDS32mm, EF62%."


def test_accepts_number_stuck_to_the_name():
    res = run(
        [c("lvidd", 48, "LVIDD48mm"), c("lvids", 32, "LVIDS32mm"), c("lvef", 62, "EF62%")], STUCK
    )
    assert len(res.accepted) == 3 and not res.rejected


def test_accepts_hyphen_inside_the_name():
    text = "LV-IDD 48mm, LVID-S 30mm, EF 67%."
    res = run(
        [c("lvidd", 48, "LV-IDD 48mm"), c("lvids", 30, "LVID-S 30mm"), c("lvef", 67, "EF 67%")],
        text,
    )
    assert len(res.accepted) == 3 and not res.rejected


def test_stuck_number_still_bound_to_the_nearest_name():
    assert reason(c("lvids", 48, "LVIDD48mm, LVIDS32mm"), STUCK) == RejectReason.binding


def test_name_inside_a_longer_word_is_not_a_name():
    # D73: with no field name before the number the value is applied as uncertain
    assert uncertain(c("lvef", 62, "EFX62%"), "EFX62%").warnings == ("binding_unverified",)
    assert uncertain(c("lvef", 62, "SEF 62%"), "SEF 62%").warnings == ("binding_unverified",)


def test_misheard_names_are_uncertain():
    text = "LVIDD 48mm, LVIDX 32mm"
    assert uncertain(c("lvids", 32, "LVIDX 32mm"), text).warnings == ("binding_unverified",)
    text = "LVIDD 48mm, AF 62%"
    assert uncertain(c("lvef", 62, "AF 62%"), text).warnings == ("binding_unverified",)


def test_misheard_name_after_another_field_name_is_rejected():
    # the nearest name before 32 is LVIDd, so 32 cannot be LVIDs
    text = "LVIDD 48mm, LVIDD 32mm"
    assert reason(c("lvids", 32, "LVIDD 32mm"), text) == RejectReason.binding


def test_binding_uses_the_utterance_not_only_the_quote():
    # review finding: a short quote must not hide the name spoken before the number
    assert reason(c("lvids", 48, "48 mm"), "LVIDd 48 mm, LVIDs 32 mm") == RejectReason.binding


def test_nearest_name_of_another_field_rejects_when_names_are_not_listed_together():
    text = "FS chưa đo, EF 55%"
    assert reason(c("fs", 55, text), text) == RejectReason.binding


def test_not_assessed_is_not_a_candidate_property():
    # user decision 2026-12-20: the LLM only returns what the doctor said
    assert "not_assessed" not in Candidate.model_fields


@pytest.mark.parametrize(
    "spoken",
    [
        "lần trên 1 phút",
        "lần trên phút",
        "lần một phút",
        "lần / phút",
        "nhịp/phút",
        "lần 1 phút",
        "lần/1 phút",
        "lần mỗi phút",
        "lần trong 1 phút",
        "lần trong một phút",
        "lần/ph",
        "l/p",
        "l/ph",
        "nhịp trên phút",
        "nhịp trên 1 phút",
        "nhịp 1 phút",
        "nhịp một phút",
        "nhịp mỗi phút",
        "chu kỳ/phút",
        "chu kỳ trên phút",
        "ck/ph",
        "bpm",
    ],
)
def test_heart_rate_whisper_unit_variants_recorded(spoken):
    quote = f"nhịp tim 78 {spoken}"
    for unit in ("lần/phút", spoken):
        item = run([c("heart_rate", 78, quote, unit=unit)], quote).accepted[0]
        assert (item.value, item.unit, item.status, item.warnings) == (
            78,
            "lần/phút",
            "recorded",
            (),
        )


def test_single_unit_field_trusts_llm_unit_when_transcript_spells_it_differently():
    quote = "nhịp tim 96 lần 1 phút"
    item = run([c("heart_rate", 96, quote, unit="lần/phút")], quote).accepted[0]
    assert (item.value, item.unit, item.status, item.warnings) == (96, "lần/phút", "recorded", ())


def test_single_unit_field_without_llm_unit_stays_unit_missing():
    quote = "nhịp tim 96"
    cand = c("heart_rate", 96, quote).model_copy(update={"unit": None})
    item = uncertain(cand, quote)
    assert item.warnings == ("unit_missing",)


def test_converted_field_still_needs_the_spoken_unit():
    quote = "LVIDd 4,8 xăng ti"
    item = uncertain(c("lvidd", 4.8, quote, unit="cm"), quote)
    assert (item.value, item.original, item.warnings) == (4.8, None, ("unit_missing",))
