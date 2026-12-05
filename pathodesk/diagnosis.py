"""Formatting shared by clinical and working-draft legacy Diagnosis migration."""

from uuid import UUID


def specimen_key(value: object) -> UUID | None:
    try:
        return UUID(str(value))
    except ValueError:
        return None


def append_specimen_diagnosis(current: str, specimen: dict, text: str, label: str) -> str:
    name = specimen.get("specimen_name") or " · ".join(
        str(specimen[field]) for field in ("specimen_type", "anatomical_source") if specimen.get(field)
    )
    heading = f"Specimen {label}" + (f" — {name}" if name else "")
    separator = "\n\n" if current else ""
    return f"{current}{separator}{heading}\n{text}"
