# Graphical report editor

The local editor is intended for synthetic data. Reports start as temporary drafts and are lost on page reload or close. Patient record management appears as unavailable. The Templates navigation opens a read-only catalog.

## Install on Windows

Use Python 3.11+ and Node.js 20.19+ or 22.12+. The browser tests use the installed Microsoft Edge by default. From the project root in PowerShell:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-test.txt
npm.cmd --prefix frontend ci
```

In the original workspace, Python is available at `.\.local-python\tools\python.exe`. To install dependencies there, use this in place of the first two commands:

```powershell
.\.local-python\tools\python.exe -m pip install -r requirements-test.txt
```

`requirements-web.txt` installs the application without the Python test dependency. Uvicorn serves the FastAPI application. HTTPX exercises the API in process, and Playwright verifies the browser against both running development servers.

## Start the application

In one PowerShell terminal at the project root, start the backend.

```powershell
.\.venv\Scripts\python.exe -m uvicorn pathodesk.api:app --host 127.0.0.1 --port 8000
```

If you're using the workspace-local runtime, run this backend command instead.

```powershell
.\.local-python\tools\python.exe -m uvicorn pathodesk.api:app --host 127.0.0.1 --port 8000
```

In a second terminal at the project root, start the frontend.

```powershell
npm.cmd --prefix frontend run dev
```

In a third terminal, open the editor.

```powershell
Start-Process 'http://127.0.0.1:5173'
```

Choose **New report** or **Open synthetic example**. For a gastric template on a new specimen, select **Gastric biopsy** or **Gastric antrum biopsy** from the specimen name suggestions.

1. Open a template beside **Gross description**. Enter a finding, add an optional measurement, choose an output format, and review the editable preview. Click **Insert into report**. For a section with existing text, choose **Append** or, when available, **Replace**. Replace is disabled when it could remove another contribution.
2. Reopen the same section for the same specimen. The most recently confirmed applicable template opens with its saved values. Change a value, remove the measurement, and click **Update template**. Only the previous contribution is replaced. To discard trial changes, close the dialog or click **Cancel**.
3. If you edited the preview and then change the form, choose **Regenerate text** to use the current selections or **Keep edited preview** to retain your wording. Review the preview again before confirming.
4. Manually rewrite or delete the inserted text in the report editor. Reopen the template and click **Update template**. Review the current and proposed text. Select the exact text to replace or place the cursor for an insertion, then confirm. Cancel to leave the report and saved form as they were.
5. In **Clinical information**, insert from specimen A and then append from specimen B. Reopen from A and confirm that updating its form leaves B's contribution in the shared field. Try entering a custom specimen name and then reselecting the original catalog name. The report text stays editable and the saved forms become accessible again when applicable.

## Report reading size

Open **Settings** in the main navigation to choose Compact (14 px), Comfortable (16 px, default), Large (19 px) or Extra large (22 px). This changes the on-screen report editor and preview immediately. The browser remembers the selected preset for this application origin. Printed preview text keeps its original typography, and the report data and generated text are independent of this preference. Drag the bottom-right handle of any report text area to change its height.

The interface serves the original variable Atkinson Hyperlegible Next font, packaged as WOFF2 from the official full font. Locally bundled Noto Sans Greek subsets cover Greek characters outside Atkinson's character set. Both SIL Open Font Licenses are in `frontend/public/fonts/`. [Atkinson source](https://github.com/googlefonts/atkinson-hyperlegible-next) · [Noto Sans source](https://github.com/notofonts/latin-greek-cyrillic)

## Run automated tests

Playwright uses its own ports, 18000 for the API and 15173 for the frontend. Run from the project root:

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
$env:PATHODESK_PYTHON = (Resolve-Path '.\.venv\Scripts\python.exe').Path
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
```

With the workspace-local interpreter:

```powershell
.\.local-python\tools\python.exe -m unittest discover -s tests -v
$env:PATHODESK_PYTHON = (Resolve-Path '.\.local-python\tools\python.exe').Path
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
```

If Edge is unavailable and Chrome is installed, set `$env:PATHODESK_BROWSER = 'chrome'` before the frontend tests.

## Architecture

- `frontend/src/` contains the workspace, shared fields and native modal wrapper, the template dialog, and CSS design tokens. `frontend/tests/` contains the browser workflows. Vite serves React locally and forwards same-origin `/api` requests to FastAPI on loopback.
- `pathodesk/api.py` loads the JSON definitions and delegates to the existing Python models and renderers. React displays conditional controls from the definition. Python checks the applicability, conditions, and values again and produces all generated clinical text. The API accepts decimal strings for decimal and range fields to preserve trailing zeros.
- Draft creation validates identifier fields and assigns internal IDs. The editor tolerates incomplete input until complete report validation or preview. First and last names combine into the model's `full_name` field. The sex control records the model's administrative gender value. The preview requires a patient name, reporting pathologist, and specimen names. Older reports with a specimen type and anatomical source pair also remain valid.
- The draft stores confirmed forms and their report contributions together. Forms are keyed by specimen ID, section and template ID, including forms that contribute to case-wide Clinical information. Closing a dialog discards unconfirmed changes. Reloading the page or replacing the draft clears the in-memory session state.
- The editor tracks character ranges for known contributions. Edits clearly outside a range preserve its association. A deletion or ambiguous edit requires a new, explicit placement before any update. Undo can restore text while ownership still requires confirmation. Contributions from separate templates may contain overlapping clinical observations.

## API endpoints

| Method and path | Purpose |
| --- | --- |
| `GET /api/specimen-names` | List deduplicated specimen names from template applicability metadata. |
| `GET /api/templates` | List template summaries. Filter by report section and the confirmed catalog name using `template_specimen_name`. Legacy clients can still filter using the specimen type and anatomical source pair. |
| `GET /api/templates/{id}` | Retrieve the full JSON-backed template definition. |
| `POST /api/templates/{id}/validate` | Validate specimen context and selections in the requested output mode. |
| `POST /api/templates/{id}/generate` | Return deterministic narrative or synoptic text. |
| `POST /api/reports/drafts` | Validate the three starting identifiers and allocate internal IDs. |
| `GET /api/reports/example` | Return the existing synthetic example report. |
| `POST /api/reports/validate` | Validate a complete report snapshot. |
| `POST /api/reports/preview` | Validate a complete snapshot and return the Python plain-text report. |

Interactive API documentation is available at `http://127.0.0.1:8000/docs` while the backend runs.

## Prototype limits

The graphical workspace supports one active case and one patient identifier per draft. Patient management, permanent saving, authentication, meaningful signatures, finalization, and graphical template administration are future work. The educational templates have no clinical validation.

## Specimen names and template lookup

Open the synthetic example or create a synthetic report. In **Specimen name**, type a fragment such as `gastric bi` or a typo such as `gastrc biposy`. Select **Gastric biopsy** with the mouse or use Arrow Down and Enter. Then open the template icon beside **Gross description** or **Microscopic description**. The first offers the reusable general mucosal gross template. The second offers both gastric and general mucosal microscopy.

Type a custom specimen name and leave the field to retain it. Typing clears the previous template association and preserves report content. A custom name is valid for manual writing and report preview. Opening a template popup for it explains that no template is associated. Use only a catalog selection to associate templates. The [complete local mapping](../references/specimen-name-catalog.md) lists the available names and corresponding template IDs.

## G085 template catalog

The backend and terminal demonstration load the same catalog from `templates/`. Restart a running backend to reload the catalog. No environment flag is needed. The G085 files remain excluded from Git pending reuse review, so a separate checkout needs an authorized local copy of the catalog.

Open **Templates** to browse the 52 names. For a worked example, open the synthetic report, select specimen A, and click the template icon beside **Gross description**. Select **Tissue identified**, choose **Exact**, and enter a count. Add the optional fragment size range. Try **No tissue identified** to see those conditional fields disappear. Return to the generated preview, edit it if desired, and insert it. Choose **Append** or **Replace**, or cancel. Switch to specimen B and check that its text is unchanged.

For gastric microscopy on specimen A, select the gastric template beside **Microscopic description**. For other modules, select a specimen name from the suggestions and open the relevant report section. Clinical information templates edit a case-level section. Gross and microscopic templates edit the selected specimen's section. Repeated observations that have no structured control can be entered in the relevant labelled text field.

## Report section order and legacy content

The editor and preview order the sections as **Diagnosis**, **Clinical information**, **Gross description**, **Microscopic description**, and **Comments**. The preview groups the entered text by section and labels each specimen-specific entry. Selecting another specimen changes the Diagnosis, Gross description, and Microscopic description fields. Clinical information and Comments apply to the entire case.

When a legacy report is validated, the backend adds the old history and findings to Clinical information under labelled headings. It appends any old diagnostic summary to Comments under **Legacy diagnostic summary (case-level)**. Existing text in either destination stays first. The legacy summary remains case-level, and specimen diagnoses are preserved.
