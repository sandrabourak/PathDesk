# Specimen-specific templates

`load_templates()` loads and validates the catalog, including shared components. Call `template.applies_to(specimen_type, anatomical_source)` when selecting a template for a specimen. Then call `generate_text` with that template and the supplied selections. The result is a plain string for review and editing. The engine has no reference to a patient's report and cannot apply the generated text.

## Terminal demonstration

From the project root in PowerShell, run the following commands after setting up the environment in the [README](../README.md).

```powershell
.\.venv\Scripts\python.exe -X utf8 -m pathodesk.template_demo
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

In the original workspace, the existing interpreter can run the same commands.

```powershell
.\.local-python\tools\python.exe -X utf8 -m pathodesk.template_demo
.\.local-python\tools\python.exe -m unittest discover -s tests -v
```

1. Select the template, a compatible specimen from the synthetic case, and the output style.
2. Follow the prompts in category and group order. Press Enter to skip an optional element, use commas between multiple choice numbers, and separate range endpoints with a space.
3. Review the draft. Press `E` to enter multiline replacement text, ending with a line that contains only a dot. Press `A` to insert into an empty section or `R` to replace an existing section. Press Enter at the preview to cancel.
4. The resulting section is printed as part of the updated report. The demonstration handles one section per run. It keeps selections and the synthetic report only in memory.

## Python example

Run this from the project root in PowerShell with the environment from the [README](../README.md). In the original workspace, you can substitute `.\.local-python\tools\python.exe`.

```powershell
@'
from pathodesk.templates import generate_text, load_templates

template = load_templates()["g085_general_mucosal_biopsy_gross"]
assert template.applies_to("Endoscopic biopsy", "Duodenum")

values = {"tissue_status": "Tissue identified", "count_basis": "Exact",
          "fragment_count": 2, "fragment_size_range": [1, 2.5]}
print(generate_text(template, values))
print()
print(generate_text(template, values, mode="synoptic"))
'@ | .\.venv\Scripts\python.exe -
```

## JSON definition

- Every template declares an `id`, `version`, `label`, report `section`, `applicability`, `source`, `clinical_review_status`, `licensing`, `elements`, and `narrative`. The current editor matches confirmed specimen names. For legacy requests using type and site, an empty or omitted `anatomical_sources` list allows any source for the listed specimen types.
- Each element has an `id`, `label`, and `kind`. Kinds are `single_choice`, `multiple_choice`, `integer`, `decimal`, `range`, `date`, and `text`. Dates use `YYYY-MM-DD`. Optional `category` and `group` labels organize prompts, `source` records provenance, and `guidance` gives the reviewer context without adding report text.
- Choice elements list the accepted strings in `choices`. Enable `allow_other` to accept an explicit object such as `{"other": "grey"}`. Multiple-choice values are nonempty arrays of unique selections, rendered in the order supplied.
- Numeric elements accept numbers and can set an inclusive `minimum` or `maximum` and a display `unit`. Integer fields require integers. Decimal fields accept finite numbers. Pass a Python `Decimal` when trailing zeros matter. Units are appended without conversion.
- A `range` accepts a pair such as `[1.2, 2.5]`. Both finite endpoints must satisfy the bounds and the lower endpoint must be less than or equal to the upper endpoint. Set `range_separator` to `to` or `en_dash`. A unit is printed once after the upper endpoint.
- Set `required` to require a selection for an active element. Omit unselected optional keys. A `when` object with `field` and `equals` can activate an element based on an earlier integer or listed single-choice element. A value submitted for an inactive element is rejected.
- `narrative` is an ordered list of sentence groups. Each group uses its first matching pattern. A pattern matches when every `{element_id}` placeholder has a supplied value and its optional `when` condition matches. Put more specific patterns first, followed by fallbacks for smaller sets of optional values. A count-equals-one rule followed by a plural fallback handles the example's inflection.
- Set `ensure_terminal_punctuation` on a sentence rule to append a full stop when the rendered text has no final full stop, question mark, or exclamation mark.
- The API catalog can expand a template's optional `components` array. Each name identifies a JSON file in the catalog's `_components/` folder containing `elements` and `narrative` arrays. Inline entries come first, followed by referenced components in the listed order. The existing model validates the expanded template, including element uniqueness and condition references.
- `default_mode` is `narrative` unless the JSON specifies `synoptic`. Synoptic output uses the element labels and formatted values in definition order. In Narrative, supplied values without a matching sentence appear as concise labelled findings.
- Narrative alternatives can use `when_all` to match explicit values together. The matching sentence accounts for fields listed in these conditions and its placeholders. For multiple-choice fields, the condition matches the exact selected list. Narrative-only formats include `{count:Words}` for small counts at the start of a sentence and `{measurement:span}` for an en-dash measurement range. These rules do not change Synoptic formatting.
- Model explicit finding states as listed choices, for example `Present`, `Absent`, and `Cannot be assessed`. Skipping the input omits the element entirely. Conditional detail fields can require an explicit parent state before accepting values.

## Educational library

The standard catalog contains 52 G085 definitions and 12 reusable components. The same loader expands component references for the web editor and terminal demonstration. For local provenance, scope and limitations, see `references/g085-manifest.json`.

The report editor uses explicit `applicability.specimen_names` associations. Each entry supplies a catalog `name` and may supply the known `specimen_type` and `anatomical_source`. Multiple templates can reference the same name. The API deduplicates names independently of template display labels. Old type and site associations remain available to legacy API clients.

Templates for clinical history and clinical findings both resolve to the case-level `clinical_information` section. Definitions using either former section key are normalized at validation without changing their fields or narrative rules.

Diagnosis templates still match the selected specimen and its catalog context. Accepted text belongs to the report-wide Diagnosis field, while each saved contribution keeps its original specimen UUID, form, version and text range. The same template can be used for different applicable specimens, with separate form instances and non-overlapping ranges. Future diagnosis-based workflows may produce independently tracked Diagnosis, Microscopic description, Immunohistochemistry or other section contributions from one confirmation. Each statement must reflect an explicitly supplied or confirmed finding. Multi-section generation remains deferred.

The G085 narrative rules combine related measurements or assessments when the necessary selections are supplied. Partial selections use shorter patterns. Narrative wording is reviewed separately from the clinical fields and synoptic output.

These G085 drafts are educational and clinically unvalidated. New definitions can use the existing component types by adding a JSON file to `templates/`. Applicability uses exact labels, conditions use equality, and the renderer uses English list punctuation. The engine checks references and values. Authors remain responsible for ensuring that any literal clinical wording in a sentence is supported by its selected values.
