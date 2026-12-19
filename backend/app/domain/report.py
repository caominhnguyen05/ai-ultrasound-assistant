from datetime import date
from typing import Literal

from pydantic import BaseModel, Field

from app.domain.fields import Registry


class Evidence(BaseModel):
    utterance_id: str
    quote: str


class FieldValue(BaseModel):
    value: float | str | None = None
    unit: str | None = None
    original: str | None = None
    status: Literal["unrecorded", "recorded", "uncertain", "not_assessed"] = "unrecorded"
    source: Literal["dictation", "manual", "default"] | None = None
    evidence: list[Evidence] = Field(default_factory=list)
    conflict: None = None
    warnings: list[str] = Field(default_factory=list)


class SectionI(BaseModel):
    patient_name: str
    patient_code: str
    birth_date: str | None = None
    sex: Literal["Nam", "Nữ"] | None = None
    address: str | None = None
    phone: str | None = None
    indication: str | None = None
    referring_doctor: str | None = None


class ReportState(BaseModel):
    section_i: SectionI
    exam_date: date
    fields: dict[str, FieldValue]


def new_report_state(section_i: SectionI, exam_date: date, registry: Registry) -> ReportState:
    return ReportState(
        section_i=section_i,
        exam_date=exam_date,
        fields={key: FieldValue() for key in registry.keys()},
    )
