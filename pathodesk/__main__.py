"""Print an entirely synthetic report with python -m pathodesk."""

from datetime import date
from uuid import uuid4

from .diagnosis import append_specimen_diagnosis
from .models import Case, PathologyReport, Patient, PatientIdentifier, Specimen, SpecimenFindings
from .reporting import render_report


def build_example_report() -> PathologyReport:
    stomach = Specimen(
        id=uuid4(),
        identifier="A",
        collection_date=date(2026, 1, 15),
        specimen_type="Endoscopic biopsy",
        anatomical_source="Gastric antrum",
        fixative_preservation="10% neutral buffered formalin",
    )
    duodenum = Specimen(
        id=uuid4(),
        identifier="B",
        collection_date=date(2026, 1, 15),
        specimen_type="Endoscopic biopsy",
        anatomical_source="Duodenum",
        fixative_preservation="Formalin (unspecified)",
    )
    case = Case(
        id=uuid4(),
        accession_number="SYN-2026-001", specimens=(stomach, duodenum),
        requesting_physician="Dr. Synthetic Referrer", date_received=date(2026, 1, 16),
    )
    patient = Patient(
        id=uuid4(),
        given_names="Synthetic",
        family_name="Patient One",
        birth_date=date(1980, 5, 12),
        administrative_gender="unknown",
        identifiers=(
            PatientIdentifier(system="https://pathodesk.example/mrn", value="000001"),
        ),
        cases=(case, Case(id=uuid4(), accession_number="SYN-2026-002")),
    )
    return PathologyReport(
        id=uuid4(),
        patient=patient,
        case_id=case.id,
        reporting_pathologist="Dr. Example",
        diagnosis=append_specimen_diagnosis(
            append_specimen_diagnosis("", stomach.model_dump(), "Mild chronic gastritis.", stomach.identifier),
            duodenum.model_dump(), "Duodenal mucosa without significant histologic abnormality.", duodenum.identifier,
        ),
        clinical_information="Intermittent upper abdominal discomfort. Mild antral erythema at endoscopy.",
        specimen_findings=(
            SpecimenFindings(
                specimen_id=stomach.id,
                gross_description="Two tan tissue fragments.",
                microscopic_description="Antral mucosa with mild chronic inflammation.",
            ),
            SpecimenFindings(
                specimen_id=duodenum.id,
                gross_description="Three pale tissue fragments.",
                microscopic_description="Duodenal mucosa with preserved villous architecture.",
            ),
        ),
        comments="Synthetic example for an educational prototype.",
    )


if __name__ == "__main__":
    print(render_report(build_example_report()))
