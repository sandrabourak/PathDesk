"""Verify the complete G085 application catalog."""

import unittest

from pathodesk.__main__ import build_example_report
from pathodesk.models import PathologyReport
from pathodesk.template_demo import _update_section
from pathodesk.templates import generate_text, load_templates


def synthetic_value(element):
    if element.kind == "single_choice":
        return element.choices[0]
    if element.kind == "multiple_choice":
        return list(element.choices[:2])
    return {
        "integer": 3, "decimal": 2.5, "range": [1, 3],
        "date": "2026-01-15", "text": "Synthetic observation.",
    }[element.kind]


class CatalogTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.catalog = load_templates()

    def test_concise_narratives_and_unchanged_synoptic(self):
        examples = (
            ("general_mucosal_biopsy_gross", {
                "tissue_status": "Tissue identified", "count_basis": "Exact",
                "fragment_count": 2, "fragment_size_range": [1, 3],
            }, "Two tissue fragments measuring 1–3 mm in greatest dimension.",
             "Tissue identified at gross examination: Tissue identified\nFragment count method: Exact\n"
             "Exact fragment count: 2\nFragment greatest dimension range: 1 to 3 mm"),
            ("gastric_biopsy_microscopic", {
                "mucosal_type": ["Antral"], "chronic_inflammation_status": "Present",
                "activity_status": "Absent", "intestinal_metaplasia_status": "Absent", "h_pylori": "Not identified",
            }, "Antral mucosa with chronic inflammation and no activity. "
               "No intestinal metaplasia identified. H. pylori not identified.",
             "Mucosal type: Antral\nChronic inflammation status: Present\nActivity status: Absent\n"
             "Intestinal metaplasia status: Absent\nH. pylori: Not identified"),
            ("gastrointestinal_polyp_microscopic", {
                "architectural_type": "Tubular", "dysplasia": "Low grade", "invasive_carcinoma_status": "Absent",
            }, "Tubular architecture with low-grade dysplasia. No invasive carcinoma identified.",
             "Architectural type: Tubular\nDysplasia: Low grade\nInvasive carcinoma status: Absent"),
        )
        for name, selections, narrative, synoptic in examples:
            with self.subTest(template=name):
                template = self.catalog[f"g085_{name}"]
                self.assertEqual(generate_text(template, selections), narrative)
                self.assertEqual(generate_text(template, selections, mode="synoptic"), synoptic)

    def test_qualifiers_uncertainty_and_partial_findings(self):
        gross = self.catalog["g085_general_mucosal_biopsy_gross"]
        estimated = {"tissue_status": "Tissue identified", "count_basis": "Estimated",
                     "estimated_fragment_count": 1, "reporting_limitation": "Received in fragments."}
        self.assertEqual(generate_text(gross, estimated),
                         "Approximately 1 tissue fragment. Gross assessment was limited as follows: Received in fragments.")
        gastric = self.catalog["g085_gastric_biopsy_microscopic"]
        for selection, expected in {
            "Not identified": "H. pylori not identified.",
            "Not assessed": "H. pylori not assessed.",
            "Unknown": "H. pylori status unknown.",
            "Cannot assess": "H. pylori cannot be assessed.",
        }.items():
            with self.subTest(selection=selection):
                self.assertEqual(generate_text(gastric, {"h_pylori": selection}), expected)
        described = generate_text(gastric, {
            "mucosal_type": ["Antral"], "activity_status": "Absent", "chronic_inflammation_status": "Present",
            "chronic_inflammation_details": "Mild, focal.", "interpretation_limitations": "Superficial sample.",
        })
        self.assertIn("Mild, focal.", described)
        self.assertIn("Superficial sample.", described)
        self.assertNotIn("H. pylori", described)
        polyp = self.catalog["g085_gastrointestinal_polyp_microscopic"]
        self.assertEqual(generate_text(polyp, {"architectural_type": "Tubular"}), "Tubular architecture.")
        self.assertEqual(generate_text(polyp, {}), "")

    def test_standard_catalog_and_rendering_in_both_modes(self):
        self.assertEqual(len(self.catalog), 52)
        for name, template in self.catalog.items():
            with self.subTest(template=name):
                self.assertTrue(name.startswith("g085_"))
                self.assertIn("clinically unvalidated", template.clinical_review_status)
                self.assertTrue(all(element.source and element.group for element in template.elements))
                selected = {}
                for element in template.elements:
                    if element.when is None or element.when.matches(selected):
                        selected[element.id] = synthetic_value(element)
                for mode in ("narrative", "synoptic"):
                    self.assertTrue(generate_text(template, selected, mode=mode))
                    if not any(element.required and element.when is None for element in template.elements):
                        self.assertEqual(generate_text(template, {}, mode=mode), "")
                data = build_example_report().model_dump()
                first, second = data["patient"]["cases"][0]["specimens"]
                first["specimen_type"] = template.applicability.specimen_types[0]
                first["anatomical_source"] = next(iter(template.applicability.anatomical_sources), "Gastric antrum")
                original = PathologyReport.model_validate(data)
                text = generate_text(template, selected)
                updated = _update_section(original, template, first["id"], text)
                if template.section == "clinical_information":
                    self.assertEqual(updated.clinical_information, text)
                    self.assertEqual(updated.specimen_findings, original.specimen_findings)
                else:
                    findings = updated.specimen_findings[0]
                    self.assertEqual(findings.specimen_id, first["id"])
                    self.assertEqual(getattr(findings, template.section), text)
                    self.assertEqual(updated.specimen_findings[1], original.specimen_findings[1])
                    self.assertEqual(updated.specimen_findings[1].specimen_id, second["id"])
                    self.assertNotEqual(getattr(original.specimen_findings[0], template.section), text)

    def test_each_field_renders_with_only_its_prerequisites(self):
        for name, template in self.catalog.items():
            fields = {element.id: element for element in template.elements}
            for target in template.elements:
                with self.subTest(template=name, element=target.id):
                    desired = {target.id: synthetic_value(target)}
                    current = target
                    while current.when:
                        desired[current.when.field] = current.when.equals
                        current = fields[current.when.field]
                    selected = {}
                    for element in template.elements:
                        if element.when and not element.when.matches(selected):
                            continue
                        if element.id in desired:
                            selected[element.id] = desired[element.id]
                        elif element.required:
                            selected[element.id] = synthetic_value(element)
                    self.assertIn(target.id, selected)
                    self.assertTrue(generate_text(template, selected))
                    self.assertIn(f"{target.label}:", generate_text(template, selected, mode="synoptic"))

    def test_gross_tissue_absence_suppresses_count_and_measurement(self):
        template = self.catalog["g085_general_mucosal_biopsy_gross"]
        absence = {"tissue_status": "No tissue identified"}
        self.assertEqual(generate_text(template, absence), "No tissue identified.")
        with self.assertRaisesRegex(ValueError, "inactive"):
            generate_text(template, {**absence, "fragment_size_range": [1, 3]})
        estimated = generate_text(template, {
            "tissue_status": "Tissue identified", "count_basis": "Estimated",
            "estimated_fragment_count": 6, "fragment_size_range": [2, 5],
        })
        self.assertIn("Approximately 6 tissue fragments", estimated)

    def test_date_validation_and_dysplasia_without_defaults(self):
        template = self.catalog["g085_general_clinical_information"]
        self.assertIn("2024-02-29", generate_text(template, {"procedure_date": "2024-02-29"}))
        with self.assertRaisesRegex(ValueError, "calendar date"):
            generate_text(template, {"procedure_date": "2025-02-29"})
        biopsy = self.catalog["g085_oesophageal_biopsy_microscopic"]
        grade = {"oesophageal_squamous_dysplasia_grade": "Low grade"}
        with self.assertRaisesRegex(ValueError, "inactive"):
            generate_text(biopsy, grade)
        result = generate_text(biopsy, {**grade, "oesophageal_squamous_dysplasia_status": "Present"})
        self.assertIn("Low grade", result)
        self.assertNotIn("Glandular", result)

    def test_requested_ancillary_never_reports_a_result(self):
        template = self.catalog["g085_oesophageal_biopsy_microscopic"]
        selected = {"investigation": "PAS", "investigation_status": "Requested"}
        self.assertNotIn("result:", generate_text(template, selected).lower())
        with self.assertRaisesRegex(ValueError, "inactive"):
            generate_text(template, {**selected, "investigation_result": "Synthetic result."})
