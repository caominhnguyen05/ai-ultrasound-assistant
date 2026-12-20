import json

from app.ai.guardrails import AcceptedValue, RejectedCandidate, RejectReason
from app.domain.utterance_result import UtteranceResult, result_from_json, result_to_json


def test_result_json_round_trip():
    text = "LVIDd 48 mm, LVIDx 30 mm"
    accepted = [
        AcceptedValue("lvidd", 48.0, "mm", "LVIDd 48 mm", "u1"),
        AcceptedValue("lvef", 55.0, "%", "EF 55", "u1", status="uncertain",
                      warnings=("binding_unverified", "unit_missing")),
        AcceptedValue("mitral_valve", ["regurgitation"], None, "hở nhẹ", "u1", detail="nhẹ"),
    ]  # fmt: skip
    rejected = [RejectedCandidate("lvids", 30.0, "LVIDx 30 mm", "u1", RejectReason.binding)]
    data = json.loads(json.dumps(result_to_json(accepted, rejected)))  # as stored in JSONB
    assert data["rejected"][0]["reason"] == "binding"
    out = result_from_json(data, utterance_id="u1", seq=1, text=text)
    assert out == UtteranceResult("u1", 1, text, accepted, rejected)
    assert isinstance(out.rejected[0].reason, RejectReason)


def test_result_from_json_reads_s2a_shape():
    data = {
        "accepted": [
            {"field": "lvef", "value": 55.0, "unit": "%", "quote": "EF 55%", "utterance_id": "u1"}
        ],
        "rejected": [
            {
                "field": "lvidd",
                "value": 48.0,
                "quote": "LVIDd 48",
                "utterance_id": "u1",
                "reason": "unit_missing",
            }
        ],
    }
    out = result_from_json(data, utterance_id="u1", seq=1, text="EF 55%. LVIDd 48")
    assert out.accepted[0].status == "recorded" and out.accepted[0].warnings == ()
    assert out.rejected[0].reason == RejectReason.unit_missing


def test_legacy_not_assessed_items_are_dropped_on_load():
    # the first S2b release could store {"status": "not_assessed"} items; they are ignored now
    data = {
        "accepted": [
            {"field": "lvidd", "value": None, "unit": None, "quote": "q", "utterance_id": "u1",
             "status": "not_assessed"},
            {"field": "lvef", "value": 55.0, "unit": "%", "quote": "EF 55%", "utterance_id": "u1"},
        ],
        "rejected": [],
    }  # fmt: skip
    out = result_from_json(data, utterance_id="u1", seq=1, text="EF 55%")
    assert [a.field for a in out.accepted] == ["lvef"]
