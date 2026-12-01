"""Render supplied report content in a predictable plain-text layout."""

from .models import PathologyReport


def _append_section(lines: list[str], title: str, content: str | None) -> None:
    if content is not None:
        lines.extend(("", title, content))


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

    _append_section(lines, "Clinical history", report.clinical_history)
    _append_section(lines, "Clinical findings", report.clinical_findings)

    findings_by_id = {entry.specimen_id: entry for entry in report.specimen_findings}
    for specimen in case.specimens:
        lines.extend((
            "",
            f"Specimen {specimen.identifier}",
            f"Type: {specimen.specimen_type}",
            f"Anatomical source: {specimen.anatomical_source}",
        ))
        if specimen.collection_date is not None:
            lines.append(f"Collection date: {specimen.collection_date.isoformat()}")
        findings = findings_by_id.get(specimen.id)
        if findings is not None:
            _append_section(lines, "Gross description", findings.gross_description)
            _append_section(lines, "Microscopic description", findings.microscopic_description)
            _append_section(lines, "Diagnosis", findings.diagnosis)

    _append_section(lines, "Diagnostic summary", report.diagnostic_summary)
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
