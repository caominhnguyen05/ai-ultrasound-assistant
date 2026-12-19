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
