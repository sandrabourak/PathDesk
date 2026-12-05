"""Validated in-memory records and report content."""

import re
from datetime import date
from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, BeforeValidator, ConfigDict, Field, StrictStr, StringConstraints, TypeAdapter
from pydantic import ValidationInfo, field_validator, model_validator

from .diagnosis import append_specimen_diagnosis, specimen_key

Label = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, pattern=r"^[^\r\n]+$")]
PatientName = Annotated[str, StringConstraints(strict=True, pattern=r"^[^\r\n]*$")]
AdministrativeSex = Literal["female", "male", "other", "unknown"]


def _blank_report_text_to_none(value: object) -> object:
    # Match the browser snapshot's whitespace set, including a standalone BOM.
    if isinstance(value, str) and all(char.isspace() or char == "\ufeff" for char in value):
        return None
    return value


ReportText = Annotated[StrictStr | None, BeforeValidator(_blank_report_text_to_none)]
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
    id: UUID
    identifier: Label
    collection_date: date | None = None
    specimen_name: Label | None = None
    template_specimen_name: Label | None = None
    specimen_type: Label | None = None
    anatomical_source: Label | None = None
    fixative_preservation: Label | None = None

    @model_validator(mode="after")
    def validate_identity(self) -> Self:
        if not self.specimen_name and not (self.specimen_type and self.anatomical_source):
            raise ValueError("specimen name is required")
        if self.template_specimen_name and (
            self.specimen_name is None or self.template_specimen_name.lower().split() != self.specimen_name.lower().split()
        ):
            raise ValueError("template association must match the confirmed specimen name")
        return self


class Case(RecordModel):
    id: UUID
    accession_number: Label
    requesting_service: Label | None = None
    requesting_physician: Label | None = None
    date_received: date | None = None
    specimens: tuple[Specimen, ...] = ()

    @model_validator(mode="after")
    def validate_specimens(self) -> Self:
        if len({specimen.id for specimen in self.specimens}) != len(self.specimens):
            raise ValueError("specimen IDs must be unique within a case")
        if len({specimen.identifier for specimen in self.specimens}) != len(self.specimens):
            raise ValueError("specimen identifiers must be unique within a case")
        return self


class Patient(RecordModel):
    id: UUID
    identifiers: tuple[PatientIdentifier, ...] = Field(min_length=1)
    given_names: PatientName
    family_name: PatientName
    birth_date: date | None = None
    administrative_gender: AdministrativeSex | None = None
    cases: tuple[Case, ...] = ()

    @field_validator("family_name")
    @classmethod
    def validate_patient_name(cls, value: str, info: ValidationInfo) -> str:
        given_names = info.data.get("given_names")
        if given_names is not None and not (given_names.strip() or value.strip()):
            raise ValueError("Patient name is required")
        return value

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
        if len({self.id, *(case.id for case in self.cases), *specimen_ids}) != 1 + len(self.cases) + len(specimen_ids):
            raise ValueError("patient, case and specimen IDs must be distinct")
        return self


class SpecimenFindings(RecordModel):
    specimen_id: UUID
    gross_description: ReportText = None
    microscopic_description: ReportText = None
    immunohistochemistry: ReportText = None
    special_stains: ReportText = None
    molecular_studies: ReportText = None


class PathologyReport(RecordModel):
    id: UUID
    patient: Patient
    case_id: UUID
    reporting_pathologist: Label
    pathologist_title: Label | None = None
    report_date: date | None = None
    diagnosis: ReportText = None
    clinical_information: ReportText = None
    specimen_findings: tuple[SpecimenFindings, ...] = ()
    comments: ReportText = None
    signature: Label | None = None
    finalized_at: AwareDatetime | None = None

    @model_validator(mode="before")
    @classmethod
    def migrate_specimen_diagnoses(cls, value: object) -> object:
        if not isinstance(value, dict):
            return value
        findings = value.get("specimen_findings")
        if not isinstance(findings, (list, tuple)) or not any(
            isinstance(entry, dict) and "diagnosis" in entry for entry in findings
        ):
            return value
        patient = Patient.model_validate(value.get("patient"))
        selected = next((case for case in patient.cases if case.id == specimen_key(value.get("case_id"))), None)
        if selected is None:
            raise ValueError("report case must belong to the patient")
        specimens = {item.id: item for item in selected.specimens}
        legacy = {}
        migrated = []
        for entry in findings:
            if isinstance(entry, dict) and "diagnosis" in entry:
                entry = dict(entry)
                key = specimen_key(entry.get("specimen_id"))
                if key not in specimens or key in legacy:
                    raise ValueError("legacy diagnoses must refer to distinct specimens in the report case")
                legacy[key] = REPORT_TEXT.validate_python(entry.pop("diagnosis"))
            migrated.append(entry)
        diagnosis = REPORT_TEXT.validate_python(value.get("diagnosis")) or ""
        for specimen in selected.specimens:
            if text := legacy.get(specimen.id):
                diagnosis = append_specimen_diagnosis(diagnosis, specimen.model_dump(), text, specimen.identifier)
        return {**value, "diagnosis": diagnosis or None, "specimen_findings": migrated}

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
            if (current := REPORT_TEXT.validate_python(data.get(target))) is not None:
                parts.append(current)
            for source, label in sources:
                previous = REPORT_TEXT.validate_python(data.pop(source, None))
                if previous is not None:
                    parts.append(f"{label}:\n{previous}")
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
        if self.id == self.patient.id or any(
            self.id == case.id or any(self.id == specimen.id for specimen in case.specimens)
            for case in self.patient.cases
        ):
            raise ValueError("report ID must be distinct from patient, case and specimen IDs")
        findings_ids = {findings.specimen_id for findings in self.specimen_findings}
        if len(findings_ids) != len(self.specimen_findings):
            raise ValueError("only one findings entry is allowed per specimen")
        if not findings_ids.issubset(specimen_ids):
            raise ValueError("report findings must refer to specimens in the report case")
        if (self.signature is None) != (self.finalized_at is None):
            raise ValueError("signature and finalization timestamp must be supplied together")
        return self
