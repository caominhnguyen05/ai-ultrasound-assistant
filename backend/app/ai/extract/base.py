from dataclasses import dataclass
from typing import Literal, Protocol

from pydantic import BaseModel

from app.domain.fields import Registry

PROMPT_VERSION = "extract_v2"


@dataclass(frozen=True)
class UtteranceInput:
    id: str
    seq: int
    text: str


class Candidate(BaseModel):
    field: str
    value: float | None = None
    unit: str | None = None
    options: list[str] = []
    text: str | None = None
    not_assessed: bool = False
    quote: str
    utterance_id: str


@dataclass(frozen=True)
class ExtractionOutput:
    candidates: list[Candidate]
    latency_ms: int
    model: str


class ExtractorError(Exception):
    """Provider or schema failure. The message is the code only, never provider output."""

    def __init__(self, kind: Literal["provider", "schema"], code: str) -> None:
        super().__init__(code)
        self.kind = kind
        self.code = code


class Extractor(Protocol):
    def extract(self, utterances: list[UtteranceInput], registry: Registry) -> ExtractionOutput: ...
