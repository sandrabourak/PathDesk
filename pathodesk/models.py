"""Validated in-memory records and report content."""

import re
from datetime import date
from typing import Annotated, Self
from uuid import UUID, uuid4

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, StringConstraints, TypeAdapter
from pydantic import field_validator, model_validator

Label = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, pattern=r"^[^\r\n]+$")]
ReportText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
REPORT_TEXT = TypeAdapter(ReportText)


class RecordModel(BaseModel):
    """Keep validated snapshots and reject unknown input fields."""

    model_config = ConfigDict(extra="forbid", frozen=True)


class PatientIdentifier(RecordModel):
    system: Label
    value: Label

    @field_validator("system")
    @classmethod
    def validate_system(cls, value: str) -> str:
        # Allow namespace URIs such as HTTPS URLs, URNs, and OIDs.
        if not re.fullmatch(r"[A-Za-z][A-Za-z0-9+.-]*:[^\s]+", value):
            raise ValueError("system must be an absolute namespace URI")
        return value


class Specimen(RecordModel):
    id: UUID = Field(default_factory=uuid4)
    identifier: Label
    collection_date: date | None = None
    specimen_name: Label | None = None
    template_specimen_name: Label | None = None
    specimen_type: Label | None = None
    anatomical_source: Label | None = None

    @model_validator(mode="after")
    def validate_identity(self) -> Self:
        if not self.specimen_name and not (self.specimen_type and self.anatomical_source):
            raise ValueError("specimen name is required")
        if self.template_specimen_name and self.template_specimen_name != self.specimen_name:
            raise ValueError("template association must match the confirmed specimen name")
        return self


class Case(RecordModel):
    id: UUID = Field(default_factory=uuid4)
    accession_number: Label
    specimens: tuple[Specimen, ...] = ()

    @model_validator(mode="after")
    def validate_specimens(self) -> Self:
        if len({specimen.id for specimen in self.specimens}) != len(self.specimens):
            raise ValueError("specimen IDs must be unique within a case")
        if len({specimen.identifier for specimen in self.specimens}) != len(self.specimens):
            raise ValueError("specimen identifiers must be unique within a case")
        return self


class Patient(RecordModel):
    id: UUID = Field(default_factory=uuid4)
    identifiers: tuple[PatientIdentifier, ...] = Field(min_length=1)
    full_name: Label
    birth_date: date | None = None
    administrative_gender: Label | None = None
    cases: tuple[Case, ...] = ()

    @model_validator(mode="after")
    def validate_relationships(self) -> Self:
        identifier_pairs = {(item.system, item.value) for item in self.identifiers}
        if len(identifier_pairs) != len(self.identifiers):
            raise ValueError("patient identifier pairs must be unique")
        if len({case.id for case in self.cases}) != len(self.cases):
            raise ValueError("case IDs must be unique within a patient")
        if len({case.accession_number for case in self.cases}) != len(self.cases):
            raise ValueError("accession numbers must be unique within a patient")
        specimen_ids = [specimen.id for case in self.cases for specimen in case.specimens]
        if len(set(specimen_ids)) != len(specimen_ids):
            raise ValueError("a specimen ID cannot be shared across a patient's cases")
        return self


class SpecimenFindings(RecordModel):
    specimen_id: UUID
    gross_description: ReportText | None = None
    microscopic_description: ReportText | None = None
    diagnosis: ReportText | None = None


class PathologyReport(RecordModel):
    patient: Patient
    case_id: UUID
    reporting_pathologist: Label
    clinical_information: ReportText | None = None
    specimen_findings: tuple[SpecimenFindings, ...] = ()
    comments: ReportText | None = None
    signature: Label | None = None
    finalized_at: AwareDatetime | None = None

    @model_validator(mode="before")
    @classmethod
    def preserve_legacy_content(cls, value: object) -> object:
        if not isinstance(value, dict) or not any(
            field in value for field in ("clinical_history", "clinical_findings", "diagnostic_summary")
        ):
            return value
        data = dict(value)
        destinations = (
            ("clinical_information", (("clinical_history", "Clinical history"),
                                     ("clinical_findings", "Clinical findings"))),
            ("comments", (("diagnostic_summary", "Legacy diagnostic summary (case-level)"),)),
        )
        for target, sources in destinations:
            parts = []
            if data.get(target) is not None:
                parts.append(REPORT_TEXT.validate_python(data[target]))
            for source, label in sources:
                previous = data.pop(source, None)
                if previous is not None:
                    parts.append(f"{label}:\n{REPORT_TEXT.validate_python(previous)}")
            if parts:
                data[target] = "\n\n".join(parts)
        return data

    @property
    def case(self) -> Case:
        for case in self.patient.cases:
            if case.id == self.case_id:
                return case
        raise ValueError("report case must belong to the patient")

    @model_validator(mode="after")
    def validate_report(self) -> Self:
        specimen_ids = {specimen.id for specimen in self.case.specimens}
        findings_ids = {findings.specimen_id for findings in self.specimen_findings}
        if len(findings_ids) != len(self.specimen_findings):
            raise ValueError("only one findings entry is allowed per specimen")
        if not findings_ids.issubset(specimen_ids):
            raise ValueError("report findings must refer to specimens in the report case")
        if (self.signature is None) != (self.finalized_at is None):
            raise ValueError("signature and finalization timestamp must be supplied together")
        return self
