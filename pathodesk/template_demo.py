"""Interactive, in-memory template demonstration for a synthetic case."""

from decimal import Decimal, InvalidOperation
from uuid import UUID, uuid4

from .__main__ import build_example_report
from .models import PathologyReport, Specimen, SpecimenFindings
from .reporting import render_report
from .templates import CHOICE_KINDS, Element, Template, generate_text, load_templates, validate_value


def build_demo_report() -> PathologyReport:
    report = build_example_report()
    data = report.model_dump()
    case = data["patient"]["cases"][0]
    case["specimens"] += (
        Specimen(id=uuid4(), identifier="C", specimen_type="Polypectomy", anatomical_source="Colon"),
        Specimen(id=uuid4(), identifier="D", specimen_type="Breast resection", anatomical_source="Breast"),
    )
    return PathologyReport.model_validate(data)


def _update_section(
    report: PathologyReport, template: Template, specimen_id: UUID, text: str
) -> PathologyReport:
    if report.finalized_at is not None:
        raise ValueError("the demonstration can only edit draft reports")
    specimen = next((item for item in report.case.specimens if item.id == specimen_id), None)
    if specimen is None or not template.applies_to_specimen(specimen):
        raise ValueError("template must apply to the selected specimen in the report case")
    data = report.model_dump()
    if template.section in SpecimenFindings.model_fields:
        entries = list(data["specimen_findings"])
        for entry in entries:
            if entry["specimen_id"] == specimen_id:
                entry[template.section] = text
                break
        else:
            entries.append({"specimen_id": specimen_id, template.section: text})
        data["specimen_findings"] = entries
    else:
        data[template.section] = text
    return PathologyReport.model_validate(data)


def _section_text(report: PathologyReport, template: Template, specimen_id: UUID) -> str | None:
    if template.section in SpecimenFindings.model_fields:
        for entry in report.specimen_findings:
            if entry.specimen_id == specimen_id:
                return getattr(entry, template.section)
        return None
    return getattr(report, template.section)


def _menu_index(raw: str, count: int) -> int:
    index = int(raw) - 1
    if not 0 <= index < count:
        raise ValueError(f"enter a number from 1 to {count}")
    return index


def _pick(labels: list[str], prompt: str) -> int | None:
    for index, label in enumerate(labels, start=1):
        print(f"  {index}. {label}")
    while raw := input(prompt).strip():
        try:
            return _menu_index(raw, len(labels))
        except ValueError:
            print(f"Enter a number from 1 to {len(labels)}, or press Enter to cancel.")
    return None


def _parse_selection(element: Element, raw: str) -> object:
    if element.kind in ("text", "date"):
        return raw
    if element.kind == "integer":
        return int(raw)
    if element.kind == "decimal":
        return Decimal(raw)
    if element.kind == "range":
        parts = raw.split()
        if len(parts) != 2:
            raise ValueError("enter two endpoints separated by a space")
        return [Decimal(part) for part in parts]

    count = len(element.choices) + int(element.allow_other)
    tokens = raw.split(",") if element.kind == "multiple_choice" else [raw]
    indices = [_menu_index(token, count) for token in tokens]
    if len(set(indices)) != len(indices):
        raise ValueError("choose each option at most once")
    choices = [
        element.choices[index] if index < len(element.choices)
        else {"other": input("Specify other: ").strip()}
        for index in indices
    ]
    return choices if element.kind == "multiple_choice" else choices[0]


def _prompt_element(element: Element) -> object | None:
    requirement = "required" if element.required else "optional, Enter skips"
    print(f"\n{element.label} ({requirement})")
    if element.kind in CHOICE_KINDS:
        options = [*element.choices, "Other (specify)"] if element.allow_other else element.choices
        for index, option in enumerate(options, start=1):
            print(f"  {index}. {option}")
        hint = "Choice numbers, separated by commas" if element.kind == "multiple_choice" else "Choice number"
    else:
        hint = {"range": "Two endpoints separated by a space", "date": "Date (YYYY-MM-DD)"}.get(element.kind, "Value")
        if element.unit:
            hint += f" in {element.unit}"
    while True:
        raw = input(f"{hint}: ").strip()
        if not raw and not element.required:
            return None
        if not raw:
            print("A value is required.")
            continue
        try:
            value = _parse_selection(element, raw)
            validate_value(element, value)
        except (ValueError, InvalidOperation) as exc:
            print(f"Invalid value: {exc}")
        else:
            return value


def _collect_selections(template: Template) -> dict[str, object]:
    selections = {}
    heading = None
    for element in template.elements:
        if element.when is not None and not element.when.matches(selections):
            continue
        next_heading = (element.category, element.group)
        if next_heading != heading:
            if any(next_heading):
                print("\n" + " / ".join(part for part in next_heading if part))
            heading = next_heading
        value = _prompt_element(element)
        if value is not None:
            selections[element.id] = value
    return selections


def _review(text: str, current: str | None) -> str | None:
    if current is not None:
        print(f"\nCurrent section:\n{current}")
    apply_label = "[R]eplace" if current is not None else "[A]pply"
    apply_key = "r" if current is not None else "a"
    while True:
        print(f"\nDraft section:\n{text}")
        action = input(f"[E]dit, {apply_label}, or Enter to cancel: ").strip().lower()
        if not action:
            return None
        if action == apply_key:
            return text
        if action == "e":
            print("Enter replacement text. Finish with a line containing only a dot.")
            lines = []
            while (line := input()) != ".":
                lines.append(line)
            replacement = "\n".join(lines).strip()
            if replacement:
                text = replacement
            else:
                print("The replacement is empty. The preview is still available.")


def run_demo(report: PathologyReport, templates: list[Template]) -> PathologyReport:
    available = []
    for template in templates:
        specimens = [item for item in report.case.specimens
                     if template.applies_to_specimen(item)]
        if specimens:
            available.append((template, specimens))
    if not available:
        print("No templates apply to this case.")
        return report
    print("PathoDesk template demonstration. Use synthetic data only.")
    index = _pick([template.label for template, _ in available], "Template (Enter cancels): ")
    if index is None:
        return report
    template, specimens = available[index]
    index = _pick(
        [f"{item.identifier}: {item.specimen_name or (item.specimen_type + ', ' + item.anatomical_source)}"
         for item in specimens],
        "Specimen (Enter cancels): ",
    )
    if index is None:
        return report
    specimen_id = specimens[index].id
    mode = input(f"Narrative [N] or synoptic [S] (Enter uses {template.default_mode}): ").strip().lower()
    while mode not in ("", "n", "s"):
        mode = input("Enter N, S, or press Enter for the default: ").strip().lower()
    text = generate_text(
        template, _collect_selections(template),
        mode={"": template.default_mode, "n": "narrative", "s": "synoptic"}[mode],
    )
    if not text:
        print("No findings were selected. The report was left unchanged.")
        return report
    edited = _review(text, _section_text(report, template, specimen_id))
    if edited is None:
        print("The report was left unchanged.")
        return report
    updated = _update_section(report, template, specimen_id, edited)
    print(f"\nUpdated synthetic report\n\n{render_report(updated)}")
    return updated


def main() -> None:
    try:
        run_demo(build_demo_report(), list(load_templates().values()))
    except (EOFError, KeyboardInterrupt):
        print("\nDemonstration cancelled.")
    except (OSError, ValueError) as exc:
        raise SystemExit(f"Could not complete the demonstration: {exc}") from exc


if __name__ == "__main__":
    main()
