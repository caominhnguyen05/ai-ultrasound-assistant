from app.ai.guardrails import AcceptedValue, RejectedCandidate, RejectReason
from app.domain.utterance_result import UtteranceResult, result_from_json, result_to_json


def test_result_json_round_trip():
    text = "LVIDd 48 mm, LVIDx 30 mm"
    accepted = [AcceptedValue("lvidd", 48.0, "mm", "LVIDd 48 mm", "u1")]
    rejected = [RejectedCandidate("lvids", 30.0, "LVIDx 30 mm", "u1", RejectReason.binding)]
    data = result_to_json(accepted, rejected)
    assert data["rejected"][0]["reason"] == "binding"
    out = result_from_json(data, utterance_id="u1", seq=1, text=text)
    assert out == UtteranceResult("u1", 1, text, accepted, rejected)
    assert isinstance(out.rejected[0].reason, RejectReason)
