import re
from collections.abc import Callable

from app.ai.extract.base import Candidate, ExtractionOutput, ExtractorError, UtteranceInput
from app.domain.fields import Registry


class MockExtractor:
    model_name = "mock"

    def __init__(
        self,
        scripted: list[Candidate] | None = None,
        fail_kind: str | None = None,
        on_call: Callable[[list[UtteranceInput]], None] | None = None,
    ) -> None:
        self._scripted = scripted
        self._fail_kind = fail_kind
        self._on_call = on_call
        self.received: list[list[UtteranceInput]] = []

    def extract(self, utterances: list[UtteranceInput], registry: Registry) -> ExtractionOutput:
        self.received.append(list(utterances))
        if self._on_call:
            self._on_call(utterances)
        if self._fail_kind == "provider":
            raise ExtractorError("provider", "mock_provider_failure")
        if self._fail_kind == "schema":
            raise ExtractorError("schema", "mock_schema_failure")
        ids = {u.id for u in utterances}
        candidates = (
            [c for c in self._scripted if c.utterance_id in ids]
            if self._scripted is not None
            else [c for u in utterances for c in _parse(u, registry)]
        )
        return ExtractionOutput(candidates=candidates, latency_ms=1, model="mock")


def _parse(u: UtteranceInput, registry: Registry) -> list[Candidate]:
    found: list[tuple[int, Candidate]] = []
    for f in registry.all():
        for alias in sorted(f.aliases, key=len, reverse=True):
            pattern = (
                rf"(?<!\w){re.escape(alias)}(?!\w)[\s:,\-]*(\d+(?:[.,]\d+)?)\s*"
                rf"({'|'.join(re.escape(x) for x in f.unit_aliases)})?"
            )
            for m in re.finditer(pattern, u.text, re.IGNORECASE):
                found.append(
                    (
                        m.start(),
                        Candidate(
                            field=f.key,
                            value=float(m.group(1).replace(",", ".")),
                            unit=f.unit,
                            quote=m.group(0).strip(),
                            utterance_id=u.id,
                        ),
                    )
                )
    return [c for _, c in sorted(found, key=lambda x: x[0])]
