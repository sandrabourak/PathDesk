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
        header, specimens = text.split("\nSpecimen A\n")
        first, remainder = specimens.split("\nSpecimen B\n")
        second, footer = remainder.split("\nDiagnostic summary\n")
        for label in ("Patient identifier:", "Date of birth:", "Administrative gender:",
                      "Accession number:", "Clinical history", "Clinical findings"):
            self.assertIn(label, header)
        for specimen in (first, second):
            for label in ("Type:", "Anatomical source:", "Collection date:", "Gross description",
                          "Microscopic description", "Diagnosis"):
                self.assertIn(label, specimen)
        self.assertIn("Two tan tissue fragments.", first)
        self.assertIn("Mild chronic gastritis.", first)
        self.assertIn("Three pale tissue fragments.", second)
        self.assertIn("Duodenal mucosa without significant histologic abnormality.", second)
        self.assertNotIn("Two tan tissue fragments.", second)
        self.assertNotIn("SYN-2026-002", text)
        self.assertIn("Comments", footer)
        self.assertIn("Reporting pathologist: Dr. Example\nStatus: Draft", footer)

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
