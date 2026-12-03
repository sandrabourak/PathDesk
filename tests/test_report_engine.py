import unittest
from datetime import datetime, timezone
from uuid import uuid4

from pydantic import ValidationError

from pathodesk.__main__ import build_example_report
from pathodesk.models import Case, PathologyReport, Patient, PatientIdentifier, Specimen
from pathodesk.reporting import render_report


class ReportEngineTests(unittest.TestCase):
    def setUp(self):
        self.report = build_example_report()
        self.data = self.report.model_dump()

    def test_hierarchy_and_independent_ids(self):
        patient = self.report.patient
        first_case, second_case = patient.cases
        first, second = first_case.specimens
        ids = {patient.id, first_case.id, second_case.id, first.id, second.id}
        self.assertEqual(len(ids), 5)
        self.assertEqual(self.report.case, first_case)

    def test_patient_identifier_serializes_to_fhir_fields(self):
        identifier = PatientIdentifier(system="urn:oid:1.2.3", value="00007")
        self.assertEqual(identifier.model_dump(), {"system": "urn:oid:1.2.3", "value": "00007"})

    def test_invalid_identifier_and_empty_patient_identifiers(self):
        for system, value in (("relative/path", "123"), ("urn:example:mrn", " ")):
            with self.subTest(system=system, value=value), self.assertRaises(ValidationError):
                PatientIdentifier(system=system, value=value)
        with self.assertRaises(ValidationError):
            Patient(full_name="Synthetic Patient", identifiers=[])

    def test_invalid_specimen_date(self):
        with self.assertRaises(ValidationError):
            Specimen(
                identifier="A", specimen_type="Biopsy", anatomical_source="Stomach",
                collection_date="2026-02-30",
            )

    def test_duplicate_specimen_labels_are_rejected(self):
        first = self.report.case.specimens[0]
        second = Specimen.model_validate({**first.model_dump(), "id": uuid4()})
        with self.assertRaisesRegex(ValidationError, "specimen identifiers must be unique"):
            Case(accession_number="SYN-DUP", specimens=(first, second))

    def test_same_specimen_label_is_allowed_in_another_case(self):
        patient = self.data["patient"]
        second_case = patient["cases"][1]
        second_case["specimens"] = ({**patient["cases"][0]["specimens"][0], "id": uuid4()},)
        self.assertEqual(Patient.model_validate(patient).cases[1].specimens[0].identifier, "A")

    def test_case_must_belong_to_patient(self):
        self.data["case_id"] = uuid4()
        with self.assertRaisesRegex(ValidationError, "case must belong to the patient"):
            PathologyReport.model_validate(self.data)

    def test_findings_cannot_follow_report_to_another_case(self):
        self.data["case_id"] = self.report.patient.cases[1].id
        with self.assertRaisesRegex(ValidationError, "specimens in the report case"):
            PathologyReport.model_validate(self.data)

    def test_duplicate_findings_are_rejected(self):
        self.data["specimen_findings"] *= 2
        with self.assertRaisesRegex(ValidationError, "one findings entry"):
            PathologyReport.model_validate(self.data)

    def test_render_preserves_specimen_associations_and_sections(self):
        self.data["specimen_findings"] = self.data["specimen_findings"][::-1]
        text = render_report(PathologyReport.model_validate(self.data))
        header, sections = text.split("\nDiagnosis\n")
        diagnoses, sections = sections.split("\nClinical information\n")
        clinical, sections = sections.split("\nGross description\n")
        gross, sections = sections.split("\nMicroscopic description\n")
        microscopic, footer = sections.split("\nComments\n")
        for label in ("Patient identifier:", "Date of birth:", "Administrative gender:",
                      "Accession number:", "Type:", "Anatomical source:", "Collection date:"):
            self.assertIn(label, header)
        self.assertIn("Specimen A\nMild chronic gastritis.", diagnoses)
        self.assertIn("Specimen B\nDuodenal mucosa without significant histologic abnormality.", diagnoses)
        self.assertIn("Intermittent upper abdominal discomfort. Mild antral erythema at endoscopy.", clinical)
        self.assertIn("Specimen A\nTwo tan tissue fragments.", gross)
        self.assertIn("Specimen B\nThree pale tissue fragments.", gross)
        self.assertIn("Specimen A\nAntral mucosa with mild chronic inflammation.", microscopic)
        self.assertNotIn("SYN-2026-002", text)
        self.assertIn("Reporting pathologist: Dr. Example\nStatus: Draft", footer)

    def test_legacy_fields_preserve_content_and_specimen_diagnoses(self):
        samples = dict(clinical_information="Current information.", clinical_history="Original history.",
                       clinical_findings="Original findings.", comments="Original comment.",
                       diagnostic_summary="Original case summary.")
        data = {**self.data, **samples}
        report = PathologyReport.model_validate(data)
        self.assertEqual(report.clinical_information, "Current information.\n\nClinical history:\nOriginal history."
                         "\n\nClinical findings:\nOriginal findings.")
        self.assertEqual(report.comments, "Original comment.\n\nLegacy diagnostic summary (case-level):"
                         "\nOriginal case summary.")
        self.assertEqual(report.specimen_findings, self.report.specimen_findings)
        self.assertEqual(data["diagnostic_summary"], "Original case summary.")
        self.assertNotIn("diagnostic_summary", report.model_dump())
        self.assertEqual(PathologyReport.model_validate(report.model_dump()), report)

    def test_optional_content_is_omitted_and_render_is_deterministic(self):
        self.data.update(comments=None, specimen_findings=())
        report = PathologyReport.model_validate(self.data)
        text = render_report(report)
        self.assertEqual(text, render_report(report))
        self.assertIn("Specimen B", text)
        for label in ("Comments", "Gross description", "Diagnosis", "Signature:"):
            self.assertNotIn(label, text)

    def test_complete_signature_metadata_is_displayed(self):
        self.data.update(signature="Dr. Example", finalized_at=datetime(2026, 1, 16, tzinfo=timezone.utc))
        text = render_report(PathologyReport.model_validate(self.data))
        self.assertIn("Status: Finalized\nSignature: Dr. Example", text)
        self.assertIn("Finalized at: 2026-01-16T00:00:00+00:00", text)

    def test_partial_or_timezone_naive_finalization_is_rejected(self):
        for fields in (
            {"signature": "Dr. Example"},
            {"finalized_at": "2026-01-16T00:00:00Z"},
            {"signature": "Dr. Example", "finalized_at": "2026-01-16T00:00:00"},
        ):
            with self.subTest(fields=fields), self.assertRaises(ValidationError):
                PathologyReport.model_validate({**self.data, **fields})
