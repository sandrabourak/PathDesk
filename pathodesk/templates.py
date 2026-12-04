"""Definition and rendering of specimen-specific reporting templates."""

import re
from collections.abc import Mapping
from datetime import date
from decimal import Decimal
from json import loads
from pathlib import Path
from string import Formatter
from typing import Annotated, Literal, Self

from pydantic import Field, StrictInt, StringConstraints, model_validator

from .models import Label, RecordModel

ElementId = Annotated[str, StringConstraints(pattern=r"^[a-z][a-z0-9_]*$")]
CHOICE_KINDS = ("single_choice", "multiple_choice")
NUMERIC_KINDS = ("integer", "decimal", "range")
OutputMode = Literal["narrative", "synoptic"]
TemplateSection = Literal["clinical_information", "gross_description", "microscopic_description",
                          "immunohistochemistry", "diagnosis", "comments"]
SelectedValue = str | int | Decimal | tuple[str, ...] | tuple[Decimal, Decimal]
TEMPLATE_DIRECTORY = Path(__file__).resolve().parents[1] / "templates"


class Condition(RecordModel):
    field: ElementId
    equals: Label | StrictInt

    def matches(self, values: Mapping[str, object]) -> bool:
        return values.get(self.field) == self.equals


class NarrativeCondition(Condition):
    equals: Label | StrictInt | tuple[Label, ...]

    def matches(self, values: Mapping[str, object]) -> bool:
        selected = values.get(self.field)
        if isinstance(self.equals, tuple):
            return isinstance(selected, (list, tuple)) and tuple(selected) == self.equals
        return selected == self.equals


class Element(RecordModel):
    id: ElementId
    label: Label
    kind: Literal["single_choice", "multiple_choice", "integer", "decimal", "range", "text", "date"]
    category: Label | None = None
    group: Label | None = None
    source: Label | None = None
    guidance: Label | None = None
    required: bool = False
    when: Condition | None = None
    choices: tuple[Label, ...] = ()
    allow_other: bool = False
    unit: Label | None = None
    minimum: Decimal | None = None
    maximum: Decimal | None = None
    range_separator: Literal["to", "en_dash"] = "to"

    @model_validator(mode="after")
    def validate_options(self) -> Self:
        if self.kind in CHOICE_KINDS:
            if not self.choices and not self.allow_other:
                raise ValueError("choice fields need choices or allow_other")
            if len(set(self.choices)) != len(self.choices):
                raise ValueError("choices must be unique")
        elif self.choices or self.allow_other:
            raise ValueError("choices and allow_other require a choice field")
        if self.kind not in NUMERIC_KINDS and any(
            value is not None for value in (self.unit, self.minimum, self.maximum)
        ):
            raise ValueError("units and numeric bounds require a numeric field")
        if self.minimum is not None and self.maximum is not None and self.minimum > self.maximum:
            raise ValueError("minimum must not exceed maximum")
        if self.kind != "range" and self.range_separator != "to":
            raise ValueError("range_separator requires a range field")
        return self


class Sentence(RecordModel):
    pattern: Label
    when: Condition | None = None
    when_all: tuple[NarrativeCondition, ...] = ()
    ensure_terminal_punctuation: bool = False

    def fields(self) -> set[str]:
        fields = {condition.field for condition in self.when_all}
        for _, name, spec, conversion in Formatter().parse(self.pattern):
            if name is None:
                continue
            if not re.fullmatch(r"[a-z][a-z0-9_]*", name) or spec not in ("", "Words", "span") or conversion:
                raise ValueError("patterns allow element placeholders and supported narrative formats")
            fields.add(name)
        if not fields:
            raise ValueError("each sentence pattern needs at least one placeholder or explicit narrative condition")
        return fields


class SpecimenName(RecordModel):
    name: Label
    specimen_type: Label | None = None
    anatomical_source: Label | None = None


class Applicability(RecordModel):
    specimen_types: Annotated[tuple[Label, ...], Field(min_length=1)]
    anatomical_sources: tuple[Label, ...] = ()
    specimen_names: tuple[SpecimenName, ...] = ()


class Template(RecordModel):
    id: ElementId
    version: Label
    label: Label
    section: TemplateSection
    applicability: Applicability
    source: Label
    clinical_review_status: Label
    licensing: Label
    default_mode: OutputMode = "narrative"
    elements: Annotated[tuple[Element, ...], Field(min_length=1)]
    narrative: Annotated[tuple[Annotated[tuple[Sentence, ...], Field(min_length=1)], ...],
                         Field(min_length=1)]

    @model_validator(mode="before")
    @classmethod
    def normalize_clinical_section(cls, value: object) -> object:
        if isinstance(value, dict) and value.get("section") in ("clinical_history", "clinical_findings"):
            return {**value, "section": "clinical_information"}
        return value

    def applies_to(self, specimen_type: str, anatomical_source: str) -> bool:
        return (
            specimen_type in self.applicability.specimen_types
            and (not self.applicability.anatomical_sources
                 or anatomical_source in self.applicability.anatomical_sources)
        )

    def applies_to_name(self, name: str) -> bool:
        return any(entry.name == name for entry in self.applicability.specimen_names)

    def applies_to_specimen(self, specimen) -> bool:
        if specimen.specimen_name is not None:
            return bool(specimen.template_specimen_name and self.applies_to_name(specimen.template_specimen_name))
        return self.applies_to(specimen.specimen_type, specimen.anatomical_source)

    @model_validator(mode="after")
    def validate_references(self) -> Self:
        elements: dict[str, Element] = {}
        for element in self.elements:
            if element.id in elements:
                raise ValueError(f"duplicate element ID: {element.id}")
            if element.when is not None:
                _check_condition(element.when, elements)
            elements[element.id] = element
        covered = set()
        for group in self.narrative:
            for sentence in group:
                fields = sentence.fields()
                if fields - elements.keys():
                    raise ValueError(f"unknown sentence fields: {sorted(fields - elements.keys())}")
                if sentence.when is not None:
                    _check_condition(sentence.when, elements)
                for condition in sentence.when_all:
                    _check_condition(condition, elements)
                for _, name, spec, _ in Formatter().parse(sentence.pattern):
                    if spec and elements[name].kind != {"Words": "integer", "span": "range"}[spec]:
                        raise ValueError(f"{name}: incompatible narrative format {spec}")
                covered.update(fields)
        if elements.keys() - covered:
            raise ValueError(f"elements without sentence patterns: {sorted(elements.keys() - covered)}")
        return self


def _check_condition(condition: Condition, elements: Mapping[str, Element]) -> None:
    target = elements.get(condition.field)
    if target is None:
        raise ValueError(f"condition must reference an available field: {condition.field}")
    expected = condition.equals
    if target.kind == "integer" and type(expected) is int:
        return
    if target.kind == "single_choice" and expected in target.choices:
        return
    if target.kind == "multiple_choice" and isinstance(expected, tuple) and expected:
        if len(set(expected)) == len(expected) and set(expected) <= set(target.choices):
            return
    raise ValueError(f"condition must match an integer or a listed single choice: {condition.field}")


def load_templates(directory: Path = TEMPLATE_DIRECTORY) -> dict[str, Template]:
    """Load the catalog and expand its shared components before validation."""
    templates = {}
    for path in sorted(directory.glob("*.json")):
        definition = loads(path.read_text(encoding="utf-8"))
        component_ids = definition.pop("components", [])
        if not isinstance(component_ids, list):
            raise ValueError(f"{path.name}: components must be an array")
        for component_id in component_ids:
            if not isinstance(component_id, str) or not re.fullmatch(r"[a-z][a-z0-9_]*", component_id):
                raise ValueError(f"{path.name}: invalid component identifier")
            component_path = directory / "_components" / f"{component_id}.json"
            component = loads(component_path.read_text(encoding="utf-8"))
            for key in ("elements", "narrative"):
                definition.setdefault(key, []).extend(component[key])
        template = Template.model_validate(definition)
        if template.id in templates:
            raise ValueError(f"{path.name}: duplicate template ID: {template.id}")
        templates[template.id] = template
    return templates


def _text(value: object) -> str:
    if not isinstance(value, str) or not value.strip():
        raise ValueError("expected non-blank text")
    return value.strip()


def _choice(element: Element, value: object) -> str:
    if isinstance(value, str) and value in element.choices:
        return value
    if element.allow_other and isinstance(value, dict) and value.keys() == {"other"}:
        return _text(value["other"])
    raise ValueError("expected a listed choice or an enabled other/specify value")


def _validate_number(element: Element, value: object) -> int | Decimal:
    if element.kind == "integer":
        if type(value) is not int:
            raise ValueError("expected an integer")
        number = value
    else:
        if type(value) not in (int, float, Decimal):
            raise ValueError("expected a decimal number")
        number = Decimal(str(value))
        if not number.is_finite():
            raise ValueError("expected a finite number")
    if element.minimum is not None and number < element.minimum:
        raise ValueError(f"expected a value of at least {element.minimum}")
    if element.maximum is not None and number > element.maximum:
        raise ValueError(f"expected a value of at most {element.maximum}")
    return number


def validate_value(element: Element, value: object) -> SelectedValue:
    """Validate a single selection. Context and required fields are checked during generation."""
    if element.kind == "text":
        return _text(value)
    if element.kind == "date":
        if isinstance(value, str) and re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value):
            try:
                return date.fromisoformat(value).isoformat()
            except ValueError:
                pass
        raise ValueError("expected a valid calendar date in YYYY-MM-DD format")
    if element.kind == "single_choice":
        return _choice(element, value)
    if element.kind == "multiple_choice":
        if not isinstance(value, (list, tuple)) or not value:
            raise ValueError("expected one or more choices")
        choices = tuple(_choice(element, item) for item in value)
        if len(set(choices)) != len(choices):
            raise ValueError("choices must not be repeated")
        return choices
    if element.kind == "range":
        if not isinstance(value, (list, tuple)) or len(value) != 2:
            raise ValueError("expected a range with two numeric endpoints")
        lower = _validate_number(element, value[0])
        upper = _validate_number(element, value[1])
        if lower > upper:
            raise ValueError("range endpoints must be in ascending order")
        return Decimal(lower), Decimal(upper)
    return _validate_number(element, value)


def _format_value(element: Element, value: SelectedValue) -> str:
    if element.kind == "range":
        lower, upper = value
        separator = " to " if element.range_separator == "to" else "\u2013"
        text = f"{lower:f}{separator}{upper:f}"
    elif isinstance(value, tuple):
        if len(value) == 1:
            return value[0]
        if len(value) == 2:
            return " and ".join(value)
        return f"{', '.join(value[:-1])}, and {value[-1]}"
    else:
        text = format(value, "f") if isinstance(value, Decimal) else str(value)
    return f"{text} {element.unit}" if element.unit else text


def _render_sentence(sentence: Sentence, formatted: Mapping[str, str]) -> str:
    words = ("Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten")
    parts = []
    for literal, name, spec, _ in Formatter().parse(sentence.pattern):
        parts.append(literal)
        if name is None:
            continue
        text = formatted[name]
        if spec == "Words":
            number, separator, unit = text.partition(" ")
            index = int(number)
            if 0 <= index < len(words):
                text = words[index] + separator + unit
        elif spec == "span":
            text = text.replace(" to ", "\u2013", 1)
        parts.append(text)
    text = "".join(parts)
    return text if not sentence.ensure_terminal_punctuation or text.endswith((".", "!", "?")) else text + "."


def generate_text(
    template: Template,
    selections: Mapping[str, object],
    *,
    mode: OutputMode | None = None,
) -> str:
    """Return a draft section without changing any input or report."""
    if mode is None:
        mode = template.default_mode
    if mode not in ("narrative", "synoptic"):
        raise ValueError(f"unknown output mode: {mode}")
    unknown = selections.keys() - {element.id for element in template.elements}
    if unknown:
        raise ValueError(f"unknown elements: {sorted(unknown)}")
    values = {}
    formatted = {}
    for element in template.elements:
        if element.when is not None and not element.when.matches(values):
            if element.id in selections:
                raise ValueError(f"{element.id}: element is inactive")
            continue
        if element.id not in selections:
            if element.required:
                raise ValueError(f"{element.id}: required value is missing")
            continue
        try:
            value = validate_value(element, selections[element.id])
        except ValueError as exc:
            raise ValueError(f"{element.id}: {exc}") from exc
        # Conditions use the selected option, not text supplied through other/specify.
        values[element.id] = selections[element.id]
        formatted[element.id] = _format_value(element, value)

    if mode == "synoptic":
        return "\n".join(
            f"{element.label}: {formatted[element.id]}"
            for element in template.elements if element.id in formatted
        )

    sentences = []
    rendered_fields = set()
    for group in template.narrative:
        for sentence in group:
            fields = sentence.fields()
            if (fields <= formatted.keys() and not fields & rendered_fields
                    and (sentence.when is None or sentence.when.matches(values))
                    and all(condition.matches(values) for condition in sentence.when_all)):
                sentences.append(_render_sentence(sentence, formatted))
                rendered_fields.update(fields)
                break
    for element in template.elements:
        if element.id in formatted and element.id not in rendered_fields:
            text = f"{element.label}: {formatted[element.id]}"
            sentences.append(text if text.endswith((".", "!", "?")) else text + ".")
    return " ".join(sentences)
