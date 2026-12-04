"""Stateless working-draft contract, separate from clinical report validation."""

import re
from datetime import date
from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import AwareDatetime, BeforeValidator, Field, StrictBool, StrictStr, StringConstraints, TypeAdapter
from pydantic import field_validator, model_validator

from .models import AdministrativeSex, PatientIdentifier, RecordModel
from .templates import ElementId, OutputMode, TemplateSection


def _calendar_date(value: object) -> object:
    if type(value) is date or isinstance(value, str) and re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value):
        return value
    raise ValueError("use an ISO calendar date (YYYY-MM-DD)")


CalendarDate = Annotated[date, BeforeValidator(_calendar_date)]
OptionalFinding = Literal["immunohistochemistry", "special_stains", "molecular_studies"]
RecordedLabel = Annotated[str, StringConstraints(strict=True, min_length=1, pattern=r"^\S(?:[^\r\n]*\S)?$")]
TextOffset = Annotated[int, Field(strict=True, ge=0, le=9_007_199_254_740_991)]
AUTHORIZATION_TIME = TypeAdapter(AwareDatetime)


class DraftPatientIdentifier(PatientIdentifier):
    system: StrictStr
    value: StrictStr


class DraftPatient(RecordModel):
    id: UUID
    identifiers: tuple[DraftPatientIdentifier, ...] = ()
    given_names: StrictStr = ""
    family_name: StrictStr = ""
    birth_date: CalendarDate | None = None
    administrative_gender: AdministrativeSex | None = None


class DraftSpecimenSections(RecordModel):
    diagnosis: StrictStr = ""
    gross_description: StrictStr = ""
    microscopic_description: StrictStr = ""
    immunohistochemistry: StrictStr = ""
    special_stains: StrictStr = ""
    molecular_studies: StrictStr = ""


class DraftSpecimen(RecordModel):
    id: UUID
    identifier: StrictStr = ""
    specimen_name: StrictStr = ""
    collection_date: CalendarDate | None = None
    fixative_preservation: StrictStr | None = None
    template_specimen_name: StrictStr | None = None
    specimen_type: StrictStr | None = None
    anatomical_source: StrictStr | None = None
    sections: DraftSpecimenSections = Field(default_factory=DraftSpecimenSections)
    expanded_findings: tuple[OptionalFinding, ...] = ()
    findings_review_required: StrictBool = False


class DraftCase(RecordModel):
    id: UUID
    accession_number: StrictStr = ""
    requesting_service: StrictStr | None = None
    requesting_physician: StrictStr | None = None
    date_received: CalendarDate | None = None
    specimens: tuple[DraftSpecimen, ...] = ()


class DraftCaseSections(RecordModel):
    clinical_information: StrictStr = ""
    comments: StrictStr = ""


class DraftChoice(RecordModel):
    choices: tuple[StrictStr | None, ...]
    other: StrictStr


DraftTemplateInput = StrictStr | tuple[StrictStr, ...] | DraftChoice


class DraftIntactLocation(RecordModel):
    kind: Literal["intact"]
    start: TextOffset
    end: TextOffset

    @model_validator(mode="after")
    def validate_order(self) -> Self:
        if self.end < self.start:
            raise ValueError("contribution end cannot precede start")
        return self


class DraftUnavailableLocation(RecordModel):
    kind: Literal["changed", "deleted"]


class DraftReportOwner(RecordModel):
    scope: Literal["report"]


class DraftSpecimenOwner(RecordModel):
    scope: Literal["specimen"]
    specimen_id: UUID


class DraftTemplateContext(RecordModel):
    specimen_id: UUID
    specimen_identifier: StrictStr
    catalog_name: RecordedLabel
    specimen_type: StrictStr | None
    anatomical_source: StrictStr | None


class DraftTemplateContribution(RecordModel):
    id: UUID
    report_id: UUID
    template_id: ElementId
    template_version: RecordedLabel
    section: TemplateSection
    owner: Annotated[DraftReportOwner | DraftSpecimenOwner, Field(discriminator="scope")]
    context: DraftTemplateContext
    optional: tuple[StrictStr, ...]
    inputs: dict[StrictStr, DraftTemplateInput]
    mode: OutputMode
    generated_text: StrictStr
    inserted_text: StrictStr
    location: Annotated[DraftIntactLocation | DraftUnavailableLocation, Field(discriminator="kind")]


class ReportDraft(RecordModel):
    id: UUID
    patient: DraftPatient
    case: DraftCase
    reporting_pathologist: StrictStr = ""
    pathologist_title: StrictStr | None = None
    report_date: CalendarDate | None = None
    signature: StrictStr | None = None
    finalized_at: StrictStr | None = None
    sections: DraftCaseSections = Field(default_factory=DraftCaseSections)
    template_contributions: tuple[DraftTemplateContribution, ...] = ()
    is_example: StrictBool = False

    @field_validator("finalized_at")
    @classmethod
    def validate_authorization_timestamp(cls, value: str | None) -> str | None:
        if value is not None:
            AUTHORIZATION_TIME.validate_python(value)
        return value

    @model_validator(mode="after")
    def validate_relationships(self) -> Self:
        specimens = {item.id: item for item in self.case.specimens}
        ids = {self.id, self.patient.id, self.case.id, *specimens}
        if len(ids) != 3 + len(self.case.specimens):
            raise ValueError("report, patient, case and specimen IDs must be distinct")
        contribution_ids = set()
        contribution_contexts = set()
        intact_ranges: dict[tuple[UUID | None, str], list[tuple[int, int]]] = {}
        for contribution in self.template_contributions:
            if contribution.id in contribution_ids:
                raise ValueError("template contribution IDs must be unique within the draft")
            contribution_ids.add(contribution.id)
            if contribution.report_id != self.id:
                raise ValueError("template contribution must belong to this report")
            key = (contribution.section, contribution.context.specimen_id, contribution.template_id)
            if key in contribution_contexts:
                raise ValueError("only one contribution per template, section and original specimen is allowed")
            contribution_contexts.add(key)
            case_wide = contribution.section in DraftCaseSections.model_fields
            if isinstance(contribution.owner, DraftReportOwner):
                if not case_wide:
                    raise ValueError("report-owned contribution requires a report-wide section")
                sections = self.sections
            else:
                if case_wide:
                    raise ValueError("specimen-owned contribution requires a specimen section")
                specimen = specimens.get(contribution.owner.specimen_id)
                if specimen is None:
                    raise ValueError("specimen-owned contribution must reference a specimen in this case")
                if contribution.context.specimen_id != specimen.id:
                    raise ValueError("specimen-owned contribution context must refer to its owning specimen")
                sections = specimen.sections
            if isinstance(contribution.location, DraftIntactLocation):
                # Browser offsets count UTF-16 code units, including both halves of a surrogate pair.
                text = getattr(sections, contribution.section).encode("utf-16-le", errors="surrogatepass")
                start, end = contribution.location.start, contribution.location.end
                if end * 2 > len(text):
                    raise ValueError("contribution range is outside its report section")
                try:
                    inserted = text[start * 2:end * 2].decode("utf-16-le")
                except UnicodeDecodeError as exc:
                    raise ValueError("intact contribution range must not split a Unicode character") from exc
                if not inserted or inserted != contribution.inserted_text:
                    raise ValueError("intact contribution range must identify its nonempty inserted text")
                owner_id = None if case_wide else contribution.owner.specimen_id
                intact_ranges.setdefault((owner_id, contribution.section), []).append((start, end))
        for ranges in intact_ranges.values():
            end = 0
            for start, next_end in sorted(ranges):
                if start < end:
                    raise ValueError("intact contribution ranges overlap within their owning section")
                end = next_end
        return self
