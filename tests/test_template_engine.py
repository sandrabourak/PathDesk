import unittest
from decimal import Decimal
from pathlib import Path

from pydantic import ValidationError

from pathodesk.templates import Template, generate_text

EXAMPLE = Path(__file__).with_name("fixtures") / "renderer.json"


class TemplateEngineTests(unittest.TestCase):
    def setUp(self):
        self.template = Template.model_validate_json(EXAMPLE.read_text(encoding="utf-8"))

    def test_section_and_specimen_applicability(self):
        self.assertEqual(self.template.section, "gross_description")
        self.assertTrue(self.template.applies_to("Endoscopic biopsy", "Duodenum"))
        self.assertFalse(self.template.applies_to("Endoscopic biopsy", "Colon"))
        self.assertFalse(self.template.applies_to("Resection", "Duodenum"))

    def test_required_fields_block_both_outputs(self):
        for mode in ("narrative", "synoptic"):
            with self.subTest(mode=mode), self.assertRaisesRegex(ValueError, "fragment_count: required"):
                generate_text(self.template, {}, mode=mode)

    def test_invalid_values(self):
        for field, value in (
            ("fragment_count", 0), ("fragment_count", True), ("fragment_count", "2"),
            ("length", -0.5), ("length", float("inf")), ("length", float("nan")),
            ("length", "2 mm"), ("colour", "tan"), ("colour", []),
            ("colour", ["blue"]), ("colour", ["tan", "tan"]),
            ("consistency", ["firm"]), ("consistency", {"other": " "}),
            ("additional_findings", ""), ("width", None), ("unknown", "value"),
        ):
            with self.subTest(field=field, value=value), self.assertRaisesRegex(ValueError, field):
                generate_text(self.template, {"fragment_count": 1, field: value})

    def test_optional_details_are_omitted_and_count_controls_grammar(self):
        self.assertEqual(generate_text(self.template, {"fragment_count": 1}), "1 tissue fragment.")
        self.assertEqual(generate_text(self.template, {"fragment_count": 3}), "3 tissue fragments.")

    def test_measurements_combine_and_each_can_stand_alone(self):
        for measurements, sentence in (
            ({"length": Decimal("2.50"), "width": 1}, "2.50 mm in length and 1 mm in width."),
            ({"length": 2.5}, "2.5 mm in length."),
            ({"width": 1}, "1 mm in width."),
        ):
            with self.subTest(measurements=measurements):
                self.assertEqual(
                    generate_text(self.template, {"fragment_count": 1, **measurements}),
                    f"1 tissue fragment. The largest fragment measures {sentence}",
                )

    def test_multiple_choices_other_and_free_text(self):
        values = {
            "fragment_count": 2,
            "colour": ["tan", "pink", {"other": "grey"}],
            "consistency": {"other": "rubbery"},
            "additional_findings": "Focal indentation.",
        }
        self.assertEqual(
            generate_text(self.template, values),
            "2 tissue fragments. Colour: tan, pink, and grey. "
            "Consistency: rubbery. Additional gross findings: Focal indentation.",
        )
        self.assertEqual(values["colour"][-1], {"other": "grey"})
        self.assertEqual(
            generate_text(self.template, {"fragment_count": 1, "colour": ["tan", "pink"]}),
            "1 tissue fragment. Colour: tan and pink.",
        )

    def test_synoptic_rows_are_in_definition_order(self):
        values = {"colour": ["tan"], "width": 1.5, "fragment_count": 2}
        self.assertEqual(
            generate_text(self.template, values, mode="synoptic"),
            "Fragment count: 2\nWidth of largest fragment: 1.5 mm\nColour: tan",
        )

    def test_required_conditional_elements_only_apply_when_active(self):
        definition = self.template.model_dump()
        definition["elements"][-1].update(
            required=True, when={"field": "consistency", "equals": "firm"}
        )
        template = Template.model_validate(definition)
        self.assertEqual(generate_text(template, {"fragment_count": 1}), "1 tissue fragment.")
        with self.assertRaisesRegex(ValueError, "additional_findings: required"):
            generate_text(template, {"fragment_count": 1, "consistency": "firm"})
        for consistency in ("soft", {"other": "firm"}):
            with self.subTest(consistency=consistency), self.assertRaisesRegex(ValueError, "inactive"):
                generate_text(template, {
                    "fragment_count": 1, "consistency": consistency, "additional_findings": "Detail"
                })
        self.assertIn("Additional gross findings: Detail", generate_text(template, {
            "fragment_count": 1, "consistency": "firm", "additional_findings": "Detail"
        }))

    def test_invalid_patterns_are_rejected_at_load_time(self):
        for pattern in ("{unknown}.", "{fragment_count.__class__}.", "No findings.", "{fragment_count"):
            with self.subTest(pattern=pattern), self.assertRaises(ValidationError):
                definition = self.template.model_dump()
                definition["narrative"][0][0]["pattern"] = pattern
                Template.model_validate(definition)

    def test_selected_fields_cannot_silently_disappear_from_narrative(self):
        definition = self.template.model_dump()
        definition["narrative"][3][0]["when"] = {"field": "fragment_count", "equals": 3}
        template = Template.model_validate(definition)
        self.assertEqual(generate_text(template, {"fragment_count": 1, "consistency": "soft"}),
                         "1 tissue fragment. Consistency: soft.")
