"""Guardrail-checked extraction result of one utterance (D69), stored as JSON on the utterance."""

from dataclasses import asdict, dataclass

from app.ai.guardrails import AcceptedValue, RejectedCandidate, RejectReason


@dataclass(frozen=True)
class UtteranceResult:
    utterance_id: str
    seq: int
    text: str
    accepted: list[AcceptedValue]
    rejected: list[RejectedCandidate]


def result_to_json(accepted: list[AcceptedValue], rejected: list[RejectedCandidate]) -> dict:
    return {
        "accepted": [asdict(a) for a in accepted],
        "rejected": [{**asdict(r), "reason": r.reason.value} for r in rejected],
    }


def result_from_json(data: dict, *, utterance_id: str, seq: int, text: str) -> UtteranceResult:
    return UtteranceResult(
        utterance_id=utterance_id,
        seq=seq,
        text=text,
        # S2a results lack status/original/detail/warnings: the defaults apply (D75)
        accepted=[
            AcceptedValue(**{**a, "warnings": tuple(a.get("warnings", ()))})
            for a in data.get("accepted", [])
            if a.get("status") != "not_assessed"  # dropped: dictation no longer produces it
        ],
        rejected=[
            RejectedCandidate(**{**r, "reason": RejectReason(r["reason"])})
            for r in data.get("rejected", [])
        ],
    )
