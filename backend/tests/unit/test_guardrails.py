from app.ai.extract.base import Candidate
from app.ai.guardrails import RejectReason, apply_guardrails
from app.domain.fields import load_registry

REG = load_registry()
T = "LVIDd 48 mm, LVIDs 32 mm, EF 62%"


def c(field, value, quote, unit=None, uid="u1"):
    unit = unit or ("%" if field == "lvef" else "mm")
    return Candidate(field=field, value=value, unit=unit, quote=quote, utterance_id=uid)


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


def test_rejects_missing_unit():
    assert reason(c("lvidd", 48, "LVIDd 48"), "LVIDd 48, LVIDs 32") == RejectReason.unit_missing


def test_rejects_other_unit():
    assert reason(c("lvidd", 4.8, "LVIDd 4,8 cm", unit="cm"), "LVIDd 4,8 cm") == (
        RejectReason.unit_mismatch
    )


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


def test_rejects_name_inside_a_longer_word():
    assert reason(c("lvef", 62, "EFX62%"), "EFX62%") == RejectReason.binding
    assert reason(c("lvef", 62, "SEF 62%"), "SEF 62%") == RejectReason.binding


def test_rejects_misheard_names():
    assert reason(c("lvids", 32, "LVIDX 32mm"), "LVIDD 48mm, LVIDX 32mm") == RejectReason.binding
    assert reason(c("lvef", 62, "AF 62%"), "LVIDD 48mm, AF 62%") == RejectReason.binding
