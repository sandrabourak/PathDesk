# PathoDesk

PathoDesk is a software engineering portfolio project simulating pathology reporting and patient record management in a single hospital. Its core workflow follows a patient through a pathology case and its specimens, from manual drafting to specimen-specific reporting assistance.

The reporting assistant will use reusable JSON templates to turn explicitly entered observations into editable clinical text through deterministic rules. Pathologists retain control of the report content and diagnosis.

Milestone 1 provides a local, in-memory report engine. Development and demos use exclusively synthetic patient data.

- [Functional requirements](docs/requirements.md)
- [Implementation roadmap and open decisions](docs/roadmap.md)
- [Development instructions](AGENTS.md)

## Run and test locally

Use Python 3.11 or newer. From the project root in PowerShell, create a virtual environment and run the synthetic demo and tests.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m pathodesk
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

In the original Windows workspace, `.\.local-python\tools\python.exe` is the workspace-local Python provisioned for verification. Run the demo and tests with it directly. On Linux and macOS, use `python3` to create the virtual environment and `.venv/bin/python` for the remaining commands.

## Code and data flow

| File | Purpose |
| --- | --- |
| `pathodesk/__init__.py` | Declares the Python package. |
| `pathodesk/models.py` | Defines the Pydantic records and validates identifiers, relationships, and report metadata. |
| `pathodesk/reporting.py` | Formats validated report data as plain text in case specimen order, joining findings by internal specimen ID. |
| `pathodesk/__main__.py` | Builds the synthetic multi-case example and prints its two-specimen report. |
| `tests/test_report_engine.py` | Exercises model validation, record relationships, and plain-text rendering with Python's built-in unittest runner. |
| `requirements.txt` | Declares Pydantic, the application dependency. |
| `.gitignore` | Excludes local interpreters, virtual environments, and Python cache files from version control. |

Python callers can build a `PathologyReport` from model instances or validate a dictionary with `PathologyReport.model_validate(data)`, then pass the result to `render_report(report)`. Use a fresh validated snapshot to edit supplied content. The renderer prints supplied findings and diagnoses verbatim as text sections. It skips absent optional fields.

The milestone uses UUIDs for internal identity. Patient name and at least one patient identifier are required. Dates accept complete calendar dates or can be left unknown. Identifier pairs are unique per patient, accessions per patient's cases, and specimen labels per case. Clinical history and findings, summary, and comments are case-level. Gross and microscopic descriptions and diagnoses belong to individual specimens. Signature text and a timezone-aware finalization timestamp can be supplied together for display. Verified signing, report versioning, and hospital-wide uniqueness are later work.
