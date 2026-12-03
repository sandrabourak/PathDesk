"""Render supplied report content in a predictable plain-text layout."""

from uuid import UUID

from .models import PathologyReport, SpecimenFindings


def _append_section(lines: list[str], title: str, content: str | None) -> None:
    if content is not None:
        lines.extend(("", title, content))


def _append_specimen_section(
    lines: list[str], report: PathologyReport, findings_by_id: dict[UUID, SpecimenFindings],
    field: str, title: str,
) -> None:
    entries = []
    for specimen in report.case.specimens:
        findings = findings_by_id.get(specimen.id)
        if findings is not None and (text := getattr(findings, field)) is not None:
            entries.append(f"Specimen {specimen.identifier}\n{text}")
    if entries:
        _append_section(lines, title, "\n\n".join(entries))


def render_report(report: PathologyReport) -> str:
    case = report.case
    patient = report.patient
    lines = ["PATHOLOGY REPORT", "", f"Patient: {patient.full_name}"]
    for identifier in patient.identifiers:
        lines.append(f"Patient identifier: {identifier.value} ({identifier.system})")
    if patient.birth_date is not None:
        lines.append(f"Date of birth: {patient.birth_date.isoformat()}")
    if patient.administrative_gender is not None:
        lines.append(f"Administrative gender: {patient.administrative_gender}")
    lines.append(f"Accession number: {case.accession_number}")

    findings_by_id = {entry.specimen_id: entry for entry in report.specimen_findings}
    for specimen in case.specimens:
        lines.extend((
            "",
            f"Specimen {specimen.identifier}",
        ))
        if specimen.specimen_name:
            lines.append(f"Specimen name: {specimen.specimen_name}")
        else:
            lines.extend((f"Type: {specimen.specimen_type}", f"Anatomical source: {specimen.anatomical_source}"))
        if specimen.collection_date is not None:
            lines.append(f"Collection date: {specimen.collection_date.isoformat()}")
    _append_specimen_section(lines, report, findings_by_id, "diagnosis", "Diagnosis")
    _append_section(lines, "Clinical information", report.clinical_information)
    _append_specimen_section(lines, report, findings_by_id, "gross_description", "Gross description")
    _append_specimen_section(lines, report, findings_by_id, "microscopic_description", "Microscopic description")
    _append_section(lines, "Comments", report.comments)
    lines.extend(("", f"Reporting pathologist: {report.reporting_pathologist}"))
    if report.finalized_at is None:
        lines.append("Status: Draft")
    else:
        lines.extend((
            "Status: Finalized",
            f"Signature: {report.signature}",
            f"Finalized at: {report.finalized_at.isoformat()}",
        ))
    return "\n".join(lines)
