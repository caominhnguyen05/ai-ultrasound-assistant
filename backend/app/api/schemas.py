import uuid
from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.ai.guardrails import RejectReason
from app.domain.report import ReportState

RequiredText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


class NewSessionRequest(BaseModel):
    patient_name: RequiredText
    patient_code: RequiredText
    birth_date: str | None = None
    sex: Literal["Nam", "Nữ"] | None = None
    address: str | None = None
    phone: str | None = None
    indication: str | None = None
    referring_doctor: str | None = None
    synthetic_confirmed: bool


class UtteranceOut(BaseModel):
    id: uuid.UUID
    seq: int
    asr_status: Literal["pending", "done", "failed"]
    asr_text: str | None
    included: bool
    no_speech_flag: bool
    error_code: str | None
    duration_ms: int | None
    created_at: datetime


class ReportOut(BaseModel):
    version: int
    state: ReportState
    utterance_basis: list[uuid.UUID]
    exported_version: int | None = None


class SessionDetail(BaseModel):
    id: uuid.UUID
    created_at: datetime
    utterances: list[UtteranceOut]
    report: ReportOut
    rejected: list["RejectedOut"]
    exports: list["ExportOut"] = Field(default_factory=list)


class SessionSummary(BaseModel):
    id: uuid.UUID
    created_at: datetime
    patient_name: str
    patient_code: str
    exam_date: date
    status: Literal["draft", "exported", "edited_after_export"]
    utterance_count: int
    updated_at: datetime


class SessionPage(BaseModel):
    items: list[SessionSummary]
    total: int
    page: int
    limit: int


class RejectedOut(BaseModel):
    field: str
    value: float | str | list[str] | None
    quote: str
    utterance_id: str
    reason: RejectReason


class ExtractResponse(BaseModel):
    outcome: Literal["applied", "noop", "discarded_stale", "failed_provider", "failed_schema"]
    report: ReportOut
    rejected: list[RejectedOut]


# Size caps for what the doctor can store in the report (the API is public until S5 adds auth).
MAX_TEXT = 2000
MAX_LIST_ITEMS = 100
Text = Annotated[str, StringConstraints(max_length=MAX_TEXT)]


class StrictRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)


class Versioned(StrictRequest):
    expected_version: int = Field(ge=1)


class InclusionRequest(Versioned):
    included: bool


class TextChange(StrictRequest):
    op: Literal["patient", "note"]
    field: str
    value: Text | None


class SetChange(StrictRequest):
    op: Literal["set"]
    field: str
    value: float | Text | Annotated[list[Text], Field(max_length=MAX_LIST_ITEMS)]
    unit: str | None = None
    detail: Text | None = None


class BlankChange(StrictRequest):
    op: Literal["clear", "not_assessed"]
    field: str


class Resolution(StrictRequest):
    op: Literal["resolve"]
    field: str
    choice: Literal["keep_manual", "use_dictation"]


class ReportPatch(Versioned):
    changes: list[TextChange | SetChange | BlankChange | Resolution] = Field(min_length=1)


class FinalizeRequest(Versioned):
    blank_fields_acknowledged: bool


class ExportOut(BaseModel):
    id: uuid.UUID
    version: int
    created_at: datetime
    filename: str


class FinalizeResponse(BaseModel):
    export: ExportOut
    report: ReportOut
