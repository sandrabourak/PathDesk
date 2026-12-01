"""Print an entirely synthetic report with python -m pathodesk."""

from datetime import date

from .models import Case, PathologyReport, Patient, PatientIdentifier, Specimen, SpecimenFindings
from .reporting import render_report


def build_example_report() -> PathologyReport:
    stomach = Specimen(
        identifier="A",
        collection_date=date(2026, 1, 15),
        specimen_type="Endoscopic biopsy",
        anatomical_source="Gastric antrum",
    )
    duodenum = Specimen(
        identifier="B",
        collection_date=date(2026, 1, 15),
        specimen_type="Endoscopic biopsy",
        anatomical_source="Duodenum",
    )
    case = Case(accession_number="SYN-2026-001", specimens=(stomach, duodenum))
    patient = Patient(
        full_name="Synthetic Patient One",
        birth_date=date(1980, 5, 12),
        administrative_gender="unknown",
        identifiers=(
            PatientIdentifier(system="https://pathodesk.example/mrn", value="000001"),
        ),
        cases=(case, Case(accession_number="SYN-2026-002")),
    )
    return PathologyReport(
        patient=patient,
        case_id=case.id,
        reporting_pathologist="Dr. Example",
        clinical_history="Intermittent upper abdominal discomfort.",
        clinical_findings="Mild antral erythema at endoscopy.",
        specimen_findings=(
            SpecimenFindings(
                specimen_id=stomach.id,
                gross_description="Two tan tissue fragments.",
                microscopic_description="Antral mucosa with mild chronic inflammation.",
                diagnosis="Mild chronic gastritis.",
            ),
            SpecimenFindings(
                specimen_id=duodenum.id,
                gross_description="Three pale tissue fragments.",
                microscopic_description="Duodenal mucosa with preserved villous architecture.",
                diagnosis="Duodenal mucosa without significant histologic abnormality.",
            ),
        ),
        diagnostic_summary="Mild chronic gastritis in specimen A.",
        comments="Synthetic example for an educational prototype.",
    )


if __name__ == "__main__":
    print(render_report(build_example_report()))
