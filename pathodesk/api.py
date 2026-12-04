"""Stateless HTTP access to PathoDesk's existing report and template logic."""

import re
from decimal import Decimal
from typing import Literal
from uuid import UUID, uuid4

from fastapi import FastAPI, HTTPException, Query
from pydantic import Field

from .__main__ import build_example_report
from .drafts import RecordedLabel, ReportDraft
from .models import Label, PathologyReport, PatientIdentifier, RecordModel
from .reporting import render_report
from .templates import OutputMode, SpecimenName, Template, TemplateSection, generate_text, load_templates

IDENTIFIER_SYSTEM = "https://pathodesk.example/mrn"
DECIMAL_INPUT = re.compile(r"[+-]?(?:[0-9]{1,32}(?:\.[0-9]{0,32})?|\.[0-9]{1,32})")


app = FastAPI(title="PathoDesk local API")
library = load_templates()


def specimen_catalog(templates: dict[str, Template]) -> list[SpecimenName]:
    names: dict[str, SpecimenName] = {}
    for template in templates.values():
        for entry in template.applicability.specimen_names:
            key = entry.name.casefold()
            if names.setdefault(key, entry) != entry:
                raise ValueError(f"inconsistent specimen catalog entry: {entry.name}")
    return [names[key] for key in sorted(names)]


@app.get("/api/specimen-names")
def list_specimen_names() -> list[SpecimenName]:
    return specimen_catalog(library)


class DraftIdentifiers(RecordModel):
    patient_identifier: Label
    accession_number: Label
    specimen_identifier: Label


class DraftCreated(RecordModel):
    report_id: UUID
    patient_id: UUID
    patient_identifier: PatientIdentifier
    case_id: UUID
    accession_number: Label
    specimen_id: UUID
    specimen_identifier: Label


class TemplateRequest(RecordModel):
    template_version: RecordedLabel
    template_specimen_name: Label | None = None
    section: TemplateSection
    specimen_type: Label | None = None
    anatomical_source: Label | None = None
    mode: OutputMode | None = None
    selections: dict[str, object] = Field(default_factory=dict)


def _template(template_id: str) -> Template:
    if template_id not in library:
        raise HTTPException(404, "Template was not found.")
    return library[template_id]


def _decimal(value: object) -> object:
    if isinstance(value, str):
        if not DECIMAL_INPUT.fullmatch(value):
            raise ValueError("enter a plain decimal number with up to 32 digits on each side")
        return Decimal(value)
    return value


def _generated_text(template_id: str, request: TemplateRequest) -> str:
    template = _template(template_id)
    if request.template_version != template.version:
        raise HTTPException(409, "The requested template version is unavailable. Reopen the template to check its version.")
    if request.section != template.section:
        raise HTTPException(422, "This template does not apply to the requested report section.")
    if (request.specimen_type is None) != (request.anatomical_source is None):
        raise HTTPException(422, "Provide both specimen type and anatomical source for legacy applicability.")
    if request.template_specimen_name is not None:
        entry = next((entry for entry in template.applicability.specimen_names
                      if entry.name == request.template_specimen_name), None)
        applies = entry is not None
        if entry is not None and request.specimen_type is not None and (
            (entry.specimen_type, entry.anatomical_source) != (request.specimen_type, request.anatomical_source)
        ):
            raise HTTPException(422, "Legacy specimen metadata does not match the confirmed specimen name.")
    else:
        applies = request.specimen_type and request.anatomical_source and template.applies_to(
            request.specimen_type, request.anatomical_source
        )
    if not applies:
        raise HTTPException(422, "This template does not apply to the selected specimen.")
    values = dict(request.selections)
    for element in template.elements:
        if element.id not in values:
            continue
        value = values[element.id]
        try:
            if element.kind == "decimal":
                values[element.id] = _decimal(value)
            elif element.kind == "range" and isinstance(value, list):
                values[element.id] = [_decimal(part) for part in value]
        except ValueError as exc:
            raise HTTPException(422, f"{element.label}: {exc}") from exc
    try:
        return generate_text(template, values, mode=request.mode)
    except ValueError as exc:
        message = str(exc)
        field, separator, detail = message.partition(": ")
        label = next((element.label for element in template.elements if element.id == field), None)
        raise HTTPException(422, f"{label}: {detail}" if label and separator else message) from exc


@app.get("/api/templates")
def list_templates(
    section: str | None = None,
    template_specimen_name: str | None = Query(default=None, min_length=1),
    specimen_type: str | None = Query(default=None, min_length=1),
    anatomical_source: str | None = Query(default=None, min_length=1),
) -> list[dict]:
    if (specimen_type is None) != (anatomical_source is None):
        raise HTTPException(422, "Provide both specimen type and anatomical source to filter templates.")
    return [
        template.model_dump(mode="json", exclude={"elements", "narrative"})
        for template in library.values()
        if (section is None or template.section == section)
        and (template.applies_to_name(template_specimen_name) if template_specimen_name is not None else
             specimen_type is None or template.applies_to(specimen_type, anatomical_source))
    ]


@app.get("/api/templates/{template_id}")
def template_definition(template_id: str) -> Template:
    return _template(template_id)


@app.post("/api/templates/{template_id}/validate")
def validate_template(template_id: str, request: TemplateRequest) -> dict[str, bool]:
    _generated_text(template_id, request)
    return {"valid": True}


@app.post("/api/templates/{template_id}/generate")
def generate_template(template_id: str, request: TemplateRequest) -> dict[str, str]:
    return {"text": _generated_text(template_id, request)}


@app.post("/api/reports/drafts", status_code=201)
def create_draft(request: DraftIdentifiers) -> DraftCreated:
    return DraftCreated(
        report_id=uuid4(), patient_id=uuid4(),
        patient_identifier=PatientIdentifier(system=IDENTIFIER_SYSTEM, value=request.patient_identifier),
        case_id=uuid4(), accession_number=request.accession_number,
        specimen_id=uuid4(), specimen_identifier=request.specimen_identifier,
    )


@app.post("/api/reports/drafts/validate")
def validate_draft(draft: ReportDraft) -> ReportDraft:
    return draft


@app.get("/api/reports/example")
def example_report() -> PathologyReport:
    data = build_example_report().model_dump()
    catalog = {(entry.specimen_type, entry.anatomical_source): entry.name
               for entry in specimen_catalog(library) if entry.specimen_type and entry.anatomical_source}
    for case in data["patient"]["cases"]:
        for specimen in case["specimens"]:
            name = catalog.get((specimen["specimen_type"], specimen["anatomical_source"]))
            if name:
                specimen.update(specimen_name=name, template_specimen_name=name)
    return PathologyReport.model_validate(data)


class ValidatedReport(RecordModel):
    valid: Literal[True] = True
    report: PathologyReport


@app.post("/api/reports/validate")
def validate_report(report: PathologyReport) -> ValidatedReport:
    return ValidatedReport(report=report)


@app.post("/api/reports/preview")
def preview_report(report: PathologyReport) -> dict[str, str]:
    return {"text": render_report(report)}
