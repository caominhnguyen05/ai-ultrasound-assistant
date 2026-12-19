from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True)
class AsrResult:
    text: str
    duration_s: float | None
    max_no_speech_prob: float | None
    latency_ms: int
    model: str


class ASRError(Exception):
    """Provider failure. The message is the code only: never a response body or transcript."""

    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.code = code


class ASRProvider(Protocol):
    def transcribe(self, audio: bytes, filename: str, content_type: str) -> AsrResult: ...
