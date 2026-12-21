from datetime import date
from typing import Literal

from pydantic import BaseModel, Field

from app.domain.fields import Registry


class Evidence(BaseModel):
    utterance_id: str
    quote: str


class Alternative(BaseModel):
    value: float | str | list[str] | None = None
    unit: str | None = None
    original: str | None = None  # spoken value and unit, only when converted (D75)
    detail: str | None = None  # verbatim text part of enum/set fields
    status: Literal["unrecorded", "recorded", "uncertain", "not_assessed"] = "unrecorded"
    source: Literal["dictation", "manual", "default"] | None = None
    evidence: list[Evidence] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)


class FieldValue(Alternative):
    conflict: list[Alternative] | None = None
    # Separate from the provenance of the manual value, for playback and D77.
    reviewed: list[Evidence] = Field(default_factory=list)
    reviewed_rejections: list[str] = Field(default_factory=list)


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
    notes: dict[str, str] = Field(default_factory=dict)


def new_report_state(section_i: SectionI, exam_date: date, registry: Registry) -> ReportState:
    return ReportState(
        section_i=section_i,
        exam_date=exam_date,
        fields={
            f.key: (
                FieldValue(value=f.default, status="recorded", source="default")  # D35
                if f.default is not None
                else FieldValue()
            )
            for f in registry.all()
        },
    )
