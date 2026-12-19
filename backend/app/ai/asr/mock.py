from app.ai.asr.base import ASRError, AsrResult

DEFAULT_TRANSCRIPT = "LVIDd 48 mm, LVIDs 32 mm, EF 62%"


class MockASR:
    def __init__(
        self,
        transcripts: list[str] | None = None,
        no_speech_prob: float = 0.0,
        fail: bool = False,
    ) -> None:
        self._transcripts = transcripts if transcripts is not None else [DEFAULT_TRANSCRIPT]
        self._no_speech_prob = no_speech_prob
        self._fail = fail
        self.calls = 0

    def transcribe(self, audio: bytes, filename: str, content_type: str) -> AsrResult:
        index = self.calls
        self.calls += 1
        if self._fail:
            raise ASRError("mock_failure")
        text = self._transcripts[index % len(self._transcripts)]
        return AsrResult(
            text=text,
            duration_s=None,
            max_no_speech_prob=self._no_speech_prob,
            latency_ms=1,
            model="mock",
        )
