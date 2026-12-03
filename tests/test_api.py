import unittest
from json import dumps
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from uuid import uuid4

from httpx import ASGITransport, AsyncClient

from pathodesk.api import app, library
from pathodesk.templates import Template, load_templates


class PathoDeskApiTests(unittest.IsolatedAsyncioTestCase):
    def test_duplicate_ids_are_rejected(self):
        original = load_templates()
        template = next(iter(original.values()))
        with TemporaryDirectory() as temporary_directory:
            directory = Path(temporary_directory)
            path = directory / "extra.json"
            extra = {**template.model_dump(mode="json"), "id": "test_extra_template"}
            path.write_text(dumps(extra), encoding="utf-8")
            self.assertIn("test_extra_template", load_templates(directory))
            (directory / "duplicate.json").write_text(dumps(extra), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "duplicate template ID"):
                load_templates(directory)

    def test_components_expand_into_the_existing_template_model(self):
        template = next(iter(load_templates().values()))
        with TemporaryDirectory() as temporary_directory:
            root = Path(temporary_directory)
            components = root / "_components"
            components.mkdir()
            payload = template.model_dump(mode="json")
            fields = {key: payload.pop(key) for key in ("elements", "narrative")}
            (components / "shared.json").write_text(dumps(fields), encoding="utf-8")
            payload["components"] = ["shared"]
            (root / "template.json").write_text(dumps(payload), encoding="utf-8")
            self.assertEqual(load_templates(root)[template.id], template)

    async def asyncSetUp(self):
        self.client = AsyncClient(transport=ASGITransport(app=app), base_url="http://test")
        self.addAsyncCleanup(self.client.aclose)
        self.gastric_context = {"specimen_type": "Endoscopic biopsy", "anatomical_source": "Gastric antrum"}

    async def test_create_draft_identifiers_without_inventing_missing_data(self):
        response = await self.client.post("/api/reports/drafts", json={
            "patient_identifier": "  SYN-012  ", "accession_number": "SYN-CASE-01", "specimen_identifier": "A",
        })
        self.assertEqual(response.status_code, 201)
        data = response.json()
        self.assertEqual(data["patient_identifier"], {"system": "https://pathodesk.example/mrn", "value": "SYN-012"})
        self.assertEqual(data["specimen_identifier"], "A")
        self.assertEqual(len({data["patient_id"], data["case_id"], data["specimen_id"]}), 3)
        self.assertNotIn("specimen_type", data)
        invalid = await self.client.post("/api/reports/drafts", json={
            "patient_identifier": " ", "accession_number": "CASE", "specimen_identifier": "A",
        })
        self.assertEqual(invalid.status_code, 422)

    async def test_template_catalog_definition_and_filter(self):
        summaries = (await self.client.get("/api/templates")).json()
        self.assertEqual(len(summaries), 52)
        self.assertNotIn("elements", summaries[0])
        filtered = await self.client.get("/api/templates", params={**self.gastric_context, "section": "gross_description"})
        self.assertEqual({item["id"] for item in filtered.json()},
                         {"g085_general_mucosal_biopsy_gross"})
        definition = (await self.client.get("/api/templates/g085_general_mucosal_biopsy_gross")).json()
        self.assertEqual(next(field["kind"] for field in definition["elements"]
                              if field["id"] == "fragment_size_range"), "range")
        self.assertEqual((await self.client.get("/api/templates/unknown")).status_code, 404)
        self.assertEqual((await self.client.get("/api/templates", params={"specimen_type": "Biopsy"})).status_code, 422)

    async def test_validates_values_and_renders_both_styles_with_decimal_precision(self):
        path = "/api/templates/g085_general_mucosal_biopsy_gross"
        request = {
            **self.gastric_context,
            "selections": {"tissue_status": "Tissue identified", "count_basis": "Exact",
                           "fragment_count": 2, "fragment_size_range": ["1.20", "2.50"]},
        }
        validation = await self.client.post(f"{path}/validate", json=request)
        self.assertEqual(validation.json(), {"valid": True})
        narrative = (await self.client.post(f"{path}/generate", json=request)).json()["text"]
        self.assertEqual(narrative, "Two tissue fragments measuring 1.20–2.50 mm in greatest dimension.")
        synoptic = (await self.client.post(f"{path}/generate", json={**request, "mode": "synoptic"})).json()["text"]
        self.assertIn("Exact fragment count: 2\nFragment greatest dimension range: 1.20 to 2.50 mm", synoptic)
        invalid = await self.client.post(f"{path}/generate", json={**request, "selections": {}})
        self.assertEqual(invalid.status_code, 422)
        self.assertIn("Tissue identified", invalid.json()["detail"])
        inapplicable = await self.client.post(f"{path}/generate", json={
            **request, "anatomical_source": "Gallbladder",
        })
        self.assertEqual(inapplicable.status_code, 422)

    async def test_conditions_and_absence_are_validated_by_python(self):
        missing_detail = await self.client.post("/api/templates/g085_general_mucosal_biopsy_gross/generate", json={
            **self.gastric_context, "selections": {"tissue_status": "Tissue identified", "count_basis": "Exact"},
        })
        self.assertEqual(missing_detail.status_code, 422)
        path = "/api/templates/g085_gastric_biopsy_microscopic/generate"
        inactive_detail = await self.client.post(path, json={
            **self.gastric_context, "selections": {"chronic_inflammation_status": "Absent",
                                                   "chronic_inflammation_details": "Synthetic detail."},
        })
        self.assertEqual(inactive_detail.status_code, 422)
        generated = await self.client.post(path, json={
            **self.gastric_context, "selections": {"chronic_inflammation_status": "Absent"},
        })
        self.assertEqual(generated.json(), {"text": "No chronic inflammation identified."})

    async def test_report_preview_and_validation_reuse_the_report_model(self):
        report = (await self.client.get("/api/reports/example")).json()
        valid = await self.client.post("/api/reports/validate", json=report)
        self.assertEqual(valid.json(), {"valid": True})
        response = await self.client.post("/api/reports/preview", json=report)
        text = response.json()["text"]
        self.assertIn("Diagnosis\nSpecimen A\nMild chronic gastritis.", text)
        self.assertIn("Specimen B\nThree pale tissue fragments.", text)
        report["specimen_findings"][0]["specimen_id"] = str(uuid4())
        self.assertEqual((await self.client.post("/api/reports/validate", json=report)).status_code, 422)

    async def test_old_clinical_template_sections_are_both_available_under_new_name(self):
        source = library["g085_general_clinical_information"].model_dump()
        entries = {
            section: Template.model_validate({**source, "id": section, "section": section})
            for section in ("clinical_history", "clinical_findings")
        }
        name = "Gastric biopsy"
        with patch.dict(library, entries):
            templates = await self.client.get("/api/templates", params={
                "section": "clinical_information", "template_specimen_name": name,
            })
            self.assertTrue(entries.keys() <= {item["id"] for item in templates.json()})
            for key, template in entries.items():
                with self.subTest(template=key):
                    self.assertEqual(template.section, "clinical_information")
                    self.assertEqual(template.model_dump()["narrative"], source["narrative"])
                    response = await self.client.post(f"/api/templates/{key}/generate", json={
                        "section": "clinical_information", "template_specimen_name": name,
                        "selections": {"procedure_date": "2026-01-15"},
                    })
                    self.assertEqual(response.json(), {"text": "The procedure date was 2026-01-15."})

    async def test_legacy_report_preview_preserves_history_findings_and_summary(self):
        report = (await self.client.get("/api/reports/example")).json()
        report.pop("clinical_information")
        report.update(clinical_history="Legacy history.", clinical_findings="Legacy findings.",
                      diagnostic_summary="Legacy case-wide summary.")
        response = await self.client.post("/api/reports/preview", json=report)
        self.assertEqual(response.status_code, 200)
        text = response.json()["text"]
        self.assertIn("Clinical information\nClinical history:\nLegacy history.\n\nClinical findings:\nLegacy findings.", text)
        self.assertIn("Legacy diagnostic summary (case-level):\nLegacy case-wide summary.", text)

    async def test_specimen_name_catalog_and_shared_template_associations(self):
        names = (await self.client.get("/api/specimen-names")).json()
        self.assertEqual(len(names), 81)
        self.assertEqual(len({entry["name"].casefold() for entry in names}), len(names))
        shared = {"g085_general_mucosal_biopsy_gross"}
        for name in ("Gastric biopsy", "Oesophageal biopsy", "Duodenal biopsy", "Colorectal biopsy"):
            result = await self.client.get("/api/templates", params={
                "template_specimen_name": name, "section": "gross_description",
            })
            self.assertEqual({template["id"] for template in result.json()}, shared)
        microscopy = await self.client.get("/api/templates", params={
            "template_specimen_name": "Gastric biopsy", "section": "microscopic_description",
        })
        self.assertEqual({item["id"] for item in microscopy.json()},
                         {"g085_general_mucosal_biopsy_microscopic", "g085_gastric_biopsy_microscopic"})
        unknown = await self.client.get("/api/templates", params={"template_specimen_name": "Gastrc biopsy"})
        self.assertEqual(unknown.json(), [])

    async def test_generation_checks_confirmed_association_and_section(self):
        url = "/api/templates/g085_general_mucosal_biopsy_gross/generate"
        request = {"template_specimen_name": "Gastric biopsy", "section": "gross_description",
                   "selections": {"tissue_status": "No tissue identified"}}
        self.assertEqual((await self.client.post(url, json=request)).status_code, 200)
        for changes in ({"template_specimen_name": "Gastrc biopsy"},
                        {"section": "microscopic_description"}, {"template_specimen_name": "Appendicectomy"}):
            self.assertEqual((await self.client.post(url, json={**request, **changes})).status_code, 422)

    async def test_custom_name_previews_without_structured_metadata(self):
        report = (await self.client.get("/api/reports/example")).json()
        first = report["patient"]["cases"][0]["specimens"][0]
        first.update(specimen_name="Synthetic custom specimen", template_specimen_name=None,
                     specimen_type=None, anatomical_source=None)
        preview = await self.client.post("/api/reports/preview", json=report)
        self.assertEqual(preview.status_code, 200)
        self.assertIn("Specimen name: Synthetic custom specimen", preview.json()["text"])
        self.assertIn("Two tan tissue fragments.", preview.json()["text"])
        first["template_specimen_name"] = "Gastric biopsy"
        self.assertEqual((await self.client.post("/api/reports/validate", json=report)).status_code, 422)
