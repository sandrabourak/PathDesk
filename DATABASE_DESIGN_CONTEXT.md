# PathoDesk database design context

The source excerpts and verified examples below describe the current prototype. For conceptual design, the subsequent [architectural requirements](docs/requirements.md) establish the independent laboratory setting, multi-authority identifiers, the completion boundary for clinical versions, exclusive report editing, hybrid storage preference, and deferred security and development access. Use those decisions alongside this inventory. The fictional hospital letterhead and legacy identifier fallback remain prototype defaults. Registry-backed reports prefer the new laboratory identifier.

The [approved conceptual ERD](docs/database-erd.md) defines durable relationships, canonical ownership and historical snapshot boundaries. The [logical data dictionary](docs/database-data-dictionary.md) records proposed tables and columns. This inventory documents the temporary prototype contracts.

## 1. Current project status

PathoDesk is a local, synthetic-data-only pathology reporting prototype. Register or find an independent patient before creating a report. The backend session retains multiple patients and working reports. The graphical editor holds one active working copy, preserves confirmed forms, and produces an unsigned A4 preview or PDF. The CLI and HTTP API also produce plain text. The API separates structural working-draft validation from canonical clinical report validation.

| Pre-database package | Verified outcome |
| --- | --- |
| 1. Clinical contracts | Separate name fields, explicit record UUIDs, administrative sex and shared narrative normalization. |
| 2. Draft architecture | Lossless selected-case wire contract with raw text, identifiers and confirmed forms. |
| 3. Template identity | Contribution UUID, exact version, explicit owner and historical context. |
| 4. Specimen integrity | Confirmed identity changes, retained-findings review, scoped reset and removal, and removal undo. |
| 5. Validation and rendering | Required template version and section, UTF-16 range validation, validated rendering and unsigned status. |
| 6. Architectural review | Verified both round-trips, aligned cross-entity UUID validation, refreshed documentation and classified open issues. |

Patient-centered refactoring adds registration, duplicate review, search, separate editing and temporary draft save and retrieval. Persistent clinical storage, production authentication, report lifecycle, issued versions, genuine authorization, audit, retention, migrations and interoperability remain future work.

## 2. Project structure

Scope covers source, manifests, tests and documentation. The template directory is shown as a boundary. Its Git-excluded clinical definitions and the separate private reference material are omitted.

```text
PathDesk/
  .gitattributes
  .gitignore
  AGENTS.md
  BRAND_GUIDELINES.md
  DATABASE_DESIGN_CONTEXT.md
  README.md
  requirements-test.txt
  requirements-web.txt
  requirements.txt
  docs/
    gui.md
    requirements.md
    roadmap.md
    templates.md
  frontend/
    index.html
    package-lock.json
    package.json
    playwright.config.ts
    tsconfig.json
    vite.config.ts
    src/
      api.ts
      App.tsx
      draftSerialization.ts
      Logo.tsx
      Patients.tsx
      main.tsx
      report.ts
      reportDocument.css
      ReportPreview.tsx
      SpecimenList.tsx
      SpecimenNameField.tsx
      styles.css
      TemplateDialog.tsx
      templateText.ts
      ui.tsx
    tests/
      catalog.spec.ts
      clinicalFields.spec.ts
      diagnosis.spec.ts
      draftSerialization.spec.ts
      reportDocument.spec.ts
      patientWorkflow.ts
      patients.spec.ts
      specimens.spec.ts
      templateLayout.spec.ts
      templateText.spec.ts
      typography.spec.ts
      workspace.spec.ts
  pathodesk/
    __init__.py
    __main__.py
    api.py
    diagnosis.py
    drafts.py
    models.py
    patients.py
    reporting.py
    template_demo.py
    templates.py
  templates/ [local definitions excluded]
  tests/
    test_api.py
    test_diagnosis.py
    test_drafts.py
    test_report_engine.py
    test_patient_workflow.py
    test_template_engine.py
    test_template_library.py
    fixtures/
      renderer.json
      report_draft.json
```

## 3. Technology stack and startup

The documented Python floor is 3.11. The verification runtime was Python 3.12.10 and Node 22.19.0 with npm 10.9.3. Backend dependencies observed locally were Pydantic 2.14.4, FastAPI 0.165.0, Uvicorn 0.55.0 and HTTPX 0.29.0. The Python suite uses standard-library unittest. React and React DOM run the editor. TypeScript checks the application, Vite serves and builds it, and Playwright runs the browser tests against the local API. The lockfile provides resolved frontend versions.

The backend is run locally with `python -m uvicorn pathodesk.api:app --host 127.0.0.1 --port 8000`. From the repository root, `npm.cmd --prefix frontend run dev` starts Vite on loopback at port 5173. Vite proxies `/api` to the backend. The test configuration uses ports 15173 and 18000 and defaults to installed Edge Chromium. `PATHODESK_WEB_PORT`, `PATHODESK_API_PORT`, `PATHODESK_PYTHON` and `PATHODESK_BROWSER` are development or test overrides. No database or clinical browser storage is configured.

**Source** [`requirements.txt`](requirements.txt#L1)

```text
pydantic>=2.10,<3
```

**Source** [`requirements-web.txt`](requirements-web.txt#L1)

```text
-r requirements.txt
fastapi>=0.116,<1
uvicorn>=0.35,<1
```

**Source** [`requirements-test.txt`](requirements-test.txt#L1)

```text
-r requirements-web.txt
httpx>=0.28,<1
```

**Source** [`frontend/package.json`](frontend/package.json#L1)

```json
{
  "name": "pathodesk-frontend",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc --noEmit && vite build",
    "test": "playwright test"
  },
  "engines": { "node": "^20.19.0 || >=22.12.0" },
  "dependencies": {
    "react": "^19.0.0",
    "react-dom": "^19.0.0"
  },
  "devDependencies": {
    "@playwright/test": "^1.51.0",
    "@types/react": "^19.0.0",
    "@types/react-dom": "^19.0.0",
    "typescript": "~5.9.0",
    "vite": "^8.0.0"
  }
}
```

**Source** [`frontend/tsconfig.json`](frontend/tsconfig.json#L1)

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "jsx": "react-jsx",
    "strict": true,
    "skipLibCheck": true,
    "types": ["vite/client"]
  },
  "include": ["src"]
}
```

**Source** [`frontend/vite.config.ts`](frontend/vite.config.ts#L1)

```typescript
import { defineConfig } from "vite";

export default defineConfig({
  server: {
    host: "127.0.0.1",
    port: Number(process.env.PATHODESK_WEB_PORT ?? 5173),
    strictPort: true,
    proxy: { "/api": `http://127.0.0.1:${Number(process.env.PATHODESK_API_PORT ?? 8000)}` },
  },
});
```

**Source** [`frontend/playwright.config.ts`](frontend/playwright.config.ts#L1)

```typescript
import { defineConfig } from "@playwright/test";

const python = process.env.PATHODESK_PYTHON ?? "python";
const webPort = 15173;
const apiPort = 18000;
const baseURL = `http://127.0.0.1:${webPort}`;

export default defineConfig({
  testDir: "./tests",
  workers: 1,
  use: {
    baseURL,
    browserName: "chromium",
    channel: process.env.PATHODESK_BROWSER ?? "msedge",
    viewport: { width: 1440, height: 900 },
  },
  webServer: [
    { command: `"${python}" -m uvicorn pathodesk.api:app --host 127.0.0.1 --port ${apiPort}`, cwd: "..",
      url: `http://127.0.0.1:${apiPort}/api/templates` },
    { command: "npm run dev -- --bypass-lock", url: baseURL,
      env: { PATHODESK_WEB_PORT: String(webPort), PATHODESK_API_PORT: String(apiPort) } },
  ],
});
```

## 4. Complete Python clinical data models

The clinical model validates identity relationships, labels, name components, identifier namespaces, the selected case, optional authorization metadata and specimen-linked findings. Eight fields share `ReportText`, including report-wide Diagnosis. Specimen findings contain only the five description and ancillary fields. Its validator maps whitespace-only input to null and preserves every character of nonblank narrative. Legacy history and findings are appended under labels in Clinical information and the legacy diagnostic summary goes into Comments.

**Source** [`pathodesk/models.py`](pathodesk/models.py#L1)

```python
"""Validated in-memory records and report content."""

import re
from datetime import date
from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, BeforeValidator, ConfigDict, Field, StrictStr, StringConstraints, TypeAdapter
from pydantic import ValidationInfo, field_validator, model_validator

from .diagnosis import append_specimen_diagnosis, specimen_key

Label = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, pattern=r"^[^\r\n]+$")]
PatientName = Annotated[str, StringConstraints(strict=True, pattern=r"^[^\r\n]*$")]
AdministrativeSex = Literal["female", "male", "other", "unknown"]


def _blank_report_text_to_none(value: object) -> object:
    # Match the browser snapshot's whitespace set, including a standalone BOM.
    if isinstance(value, str) and all(char.isspace() or char == "\ufeff" for char in value):
        return None
    return value


ReportText = Annotated[StrictStr | None, BeforeValidator(_blank_report_text_to_none)]
REPORT_TEXT = TypeAdapter(ReportText)


class RecordModel(BaseModel):
    """Keep validated snapshots and reject unknown input fields."""

    model_config = ConfigDict(extra="forbid", frozen=True)


class PatientIdentifier(RecordModel):
    system: Label
    value: Label

    @field_validator("system")
    @classmethod
    def validate_system(cls, value: str) -> str:
        # Allow namespace URIs such as HTTPS URLs, URNs, and OIDs.
        if not re.fullmatch(r"[A-Za-z][A-Za-z0-9+.-]*:[^\s]+", value):
            raise ValueError("system must be an absolute namespace URI")
        return value


class Specimen(RecordModel):
    id: UUID
    identifier: Label
    collection_date: date | None = None
    specimen_name: Label | None = None
    template_specimen_name: Label | None = None
    specimen_type: Label | None = None
    anatomical_source: Label | None = None
    fixative_preservation: Label | None = None

    @model_validator(mode="after")
    def validate_identity(self) -> Self:
        if not self.specimen_name and not (self.specimen_type and self.anatomical_source):
            raise ValueError("specimen name is required")
        if self.template_specimen_name and (
            self.specimen_name is None or self.template_specimen_name.lower().split() != self.specimen_name.lower().split()
        ):
            raise ValueError("template association must match the confirmed specimen name")
        return self


class Case(RecordModel):
    id: UUID
    accession_number: Label
    requesting_service: Label | None = None
    requesting_physician: Label | None = None
    date_received: date | None = None
    specimens: tuple[Specimen, ...] = ()

    @model_validator(mode="after")
    def validate_specimens(self) -> Self:
        if len({specimen.id for specimen in self.specimens}) != len(self.specimens):
            raise ValueError("specimen IDs must be unique within a case")
        if len({specimen.identifier for specimen in self.specimens}) != len(self.specimens):
            raise ValueError("specimen identifiers must be unique within a case")
        return self


class Patient(RecordModel):
    id: UUID
    identifiers: tuple[PatientIdentifier, ...] = Field(min_length=1)
    given_names: PatientName
    family_name: PatientName
    birth_date: date | None = None
    administrative_gender: AdministrativeSex | None = None
    cases: tuple[Case, ...] = ()

    @field_validator("family_name")
    @classmethod
    def validate_patient_name(cls, value: str, info: ValidationInfo) -> str:
        given_names = info.data.get("given_names")
        if given_names is not None and not (given_names.strip() or value.strip()):
            raise ValueError("Patient name is required")
        return value

    @model_validator(mode="after")
    def validate_relationships(self) -> Self:
        identifier_pairs = {(item.system, item.value) for item in self.identifiers}
        if len(identifier_pairs) != len(self.identifiers):
            raise ValueError("patient identifier pairs must be unique")
        if len({case.id for case in self.cases}) != len(self.cases):
            raise ValueError("case IDs must be unique within a patient")
        if len({case.accession_number for case in self.cases}) != len(self.cases):
            raise ValueError("accession numbers must be unique within a patient")
        specimen_ids = [specimen.id for case in self.cases for specimen in case.specimens]
        if len(set(specimen_ids)) != len(specimen_ids):
            raise ValueError("a specimen ID cannot be shared across a patient's cases")
        if len({self.id, *(case.id for case in self.cases), *specimen_ids}) != 1 + len(self.cases) + len(specimen_ids):
            raise ValueError("patient, case and specimen IDs must be distinct")
        return self


class SpecimenFindings(RecordModel):
    specimen_id: UUID
    gross_description: ReportText = None
    microscopic_description: ReportText = None
    immunohistochemistry: ReportText = None
    special_stains: ReportText = None
    molecular_studies: ReportText = None


class PathologyReport(RecordModel):
    id: UUID
    patient: Patient
    case_id: UUID
    reporting_pathologist: Label
    pathologist_title: Label | None = None
    report_date: date | None = None
    diagnosis: ReportText = None
    clinical_information: ReportText = None
    specimen_findings: tuple[SpecimenFindings, ...] = ()
    comments: ReportText = None
    signature: Label | None = None
    finalized_at: AwareDatetime | None = None

    @model_validator(mode="before")
    @classmethod
    def migrate_specimen_diagnoses(cls, value: object) -> object:
        if not isinstance(value, dict):
            return value
        findings = value.get("specimen_findings")
        if not isinstance(findings, (list, tuple)) or not any(
            isinstance(entry, dict) and "diagnosis" in entry for entry in findings
        ):
            return value
        patient = Patient.model_validate(value.get("patient"))
        selected = next((case for case in patient.cases if case.id == specimen_key(value.get("case_id"))), None)
        if selected is None:
            raise ValueError("report case must belong to the patient")
        specimens = {item.id: item for item in selected.specimens}
        legacy = {}
        migrated = []
        for entry in findings:
            if isinstance(entry, dict) and "diagnosis" in entry:
                entry = dict(entry)
                key = specimen_key(entry.get("specimen_id"))
                if key not in specimens or key in legacy:
                    raise ValueError("legacy diagnoses must refer to distinct specimens in the report case")
                legacy[key] = REPORT_TEXT.validate_python(entry.pop("diagnosis"))
            migrated.append(entry)
        diagnosis = REPORT_TEXT.validate_python(value.get("diagnosis")) or ""
        for specimen in selected.specimens:
            if text := legacy.get(specimen.id):
                diagnosis = append_specimen_diagnosis(diagnosis, specimen.model_dump(), text, specimen.identifier)
        return {**value, "diagnosis": diagnosis or None, "specimen_findings": migrated}

    @model_validator(mode="before")
    @classmethod
    def preserve_legacy_content(cls, value: object) -> object:
        if not isinstance(value, dict) or not any(
            field in value for field in ("clinical_history", "clinical_findings", "diagnostic_summary")
        ):
            return value
        data = dict(value)
        destinations = (
            ("clinical_information", (("clinical_history", "Clinical history"),
                                     ("clinical_findings", "Clinical findings"))),
            ("comments", (("diagnostic_summary", "Legacy diagnostic summary (case-level)"),)),
        )
        for target, sources in destinations:
            parts = []
            if (current := REPORT_TEXT.validate_python(data.get(target))) is not None:
                parts.append(current)
            for source, label in sources:
                previous = REPORT_TEXT.validate_python(data.pop(source, None))
                if previous is not None:
                    parts.append(f"{label}:\n{previous}")
            if parts:
                data[target] = "\n\n".join(parts)
        return data

    @property
    def case(self) -> Case:
        for case in self.patient.cases:
            if case.id == self.case_id:
                return case
        raise ValueError("report case must belong to the patient")

    @model_validator(mode="after")
    def validate_report(self) -> Self:
        specimen_ids = {specimen.id for specimen in self.case.specimens}
        if self.id == self.patient.id or any(
            self.id == case.id or any(self.id == specimen.id for specimen in case.specimens)
            for case in self.patient.cases
        ):
            raise ValueError("report ID must be distinct from patient, case and specimen IDs")
        findings_ids = {findings.specimen_id for findings in self.specimen_findings}
        if len(findings_ids) != len(self.specimen_findings):
            raise ValueError("only one findings entry is allowed per specimen")
        if not findings_ids.issubset(specimen_ids):
            raise ValueError("report findings must refer to specimens in the report case")
        if (self.signature is None) != (self.finalized_at is None):
            raise ValueError("signature and finalization timestamp must be supplied together")
        return self
```

### Canonical registered patients and temporary report state

Registration requires first and last names and a valid nonfuture calendar birth date. Middle names, administrative sex, external identifiers, address, phone, email and patient comments are optional. A generated UUID and provisional LAB-<session prefix>-<counter> identifier remain stable in the backend process. The random prefix changes on restart and the counter increases for each registered patient in that session. It is not a permanent numbering policy.

Names are compared with NFC, casefolding, and normalized whitespace, preserving original spelling in the record. Potential matches use first name, last name and birth date. An explicit confirmation must cover the current matching IDs. Register and report-create requests use UUID idempotency keys. Independent patient and report revisions reject stale writes without introducing production editing locks.

**Source** [`pathodesk/patients.py`](pathodesk/patients.py#L1)

```python
"""Canonical synthetic patient records and the prototype session repository."""

from datetime import date, datetime, timezone
from threading import RLock
from unicodedata import normalize
from uuid import UUID, uuid4

from pydantic import AwareDatetime, Field, StrictStr, field_validator

from .drafts import CalendarDate, DraftCase, DraftPatient, DraftPatientIdentifier, DraftSpecimen, ReportDraft
from .models import AdministrativeSex, Label, PatientIdentifier, PatientName, RecordModel

LAB_SYSTEM = "https://pathodesk.example/laboratory-patient"


class PatientDetails(RecordModel):
    first_name: PatientName
    middle_names: PatientName | None = None
    last_name: PatientName
    birth_date: CalendarDate
    administrative_gender: AdministrativeSex | None = None
    external_identifiers: tuple[PatientIdentifier, ...] = ()
    street_address: Label | None = None
    address_line_2: Label | None = None
    postal_code: Label | None = None
    city: Label | None = None
    region: Label | None = None
    country: Label | None = None
    telephone: Label | None = None
    email: Label | None = None
    comments: StrictStr | None = None

    @field_validator("first_name", "last_name")
    @classmethod
    def required_name(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("enter a name")
        return value

    @field_validator("birth_date")
    @classmethod
    def past_or_today(cls, value: date) -> date:
        if value > date.today():
            raise ValueError("date of birth cannot be in the future")
        return value

    @field_validator("external_identifiers")
    @classmethod
    def external_only(cls, values: tuple[PatientIdentifier, ...]) -> tuple[PatientIdentifier, ...]:
        pairs = {(item.system, item.value) for item in values}
        if len(pairs) != len(values) or any(item.system == LAB_SYSTEM for item in values):
            raise ValueError("enter distinct external identifiers outside the laboratory namespace")
        return values


class RegisteredPatient(PatientDetails):
    id: UUID
    laboratory_identifier: str
    created_at: AwareDatetime
    modified_at: AwareDatetime
    revision: int

    def snapshot(self) -> DraftPatient:
        return DraftPatient(
            id=self.id,
            identifiers=(DraftPatientIdentifier(system=LAB_SYSTEM, value=self.laboratory_identifier),
                         *(DraftPatientIdentifier(**item.model_dump()) for item in self.external_identifiers)),
            given_names=" ".join(part for part in (self.first_name, self.middle_names) if part and part.strip()),
            family_name=self.last_name, birth_date=self.birth_date,
            administrative_gender=self.administrative_gender,
        )


class RegisterPatient(PatientDetails):
    request_id: UUID
    confirmed_matches: tuple[UUID, ...] = ()


class UpdatePatient(PatientDetails):
    revision: int = Field(strict=True, ge=1)
    confirmed_matches: tuple[UUID, ...] = ()


class CreateReport(RecordModel):
    request_id: UUID
    patient_id: UUID
    accession_number: Label
    specimen_identifier: Label


class StoredReport(RecordModel):
    draft: ReportDraft
    revision: int
    created_at: AwareDatetime
    modified_at: AwareDatetime


class SaveReport(RecordModel):
    draft: ReportDraft
    revision: int = Field(strict=True, ge=1)


class ReportSummary(RecordModel):
    id: UUID
    accession_number: str
    report_date: date | None
    created_at: AwareDatetime
    specimen_names: tuple[str, ...]
    reporting_pathologist: str


class PatientSummary(RecordModel):
    id: UUID
    display_name: str
    laboratory_identifier: str
    birth_date: date
    administrative_gender: AdministrativeSex | None
    report_count: int


class SessionConflict(ValueError):
    pass


class SessionMissing(KeyError):
    pass


class PatientMatches(SessionConflict):
    def __init__(self, matches: list[PatientSummary]):
        self.matches = matches


def matching_name(value: str) -> str:
    return " ".join(normalize("NFC", value).casefold().split())


def identity(details: PatientDetails) -> tuple[str, str, date]:
    return matching_name(details.first_name), matching_name(details.last_name), details.birth_date


class PatientSession:
    """One local process. Protect check-and-write operations with a short lock."""

    def __init__(self):
        self._lock = RLock()
        self._patients: dict[UUID, RegisteredPatient] = {}
        self._reports: dict[UUID, StoredReport] = {}
        self._specimen_owners: dict[UUID, UUID] = {}
        self._registrations: dict[UUID, tuple[RegisterPatient, UUID]] = {}
        self._creations: dict[UUID, tuple[CreateReport, UUID]] = {}
        self._number_prefix = uuid4().hex[:12].upper()
        self._next_number = 1

    def _laboratory_identifier(self) -> str:
        identifier = f"LAB-{self._number_prefix}-{self._next_number:06d}"
        self._next_number += 1
        return identifier

    def patient(self, patient_id: UUID) -> RegisteredPatient:
        with self._lock:
            if patient_id not in self._patients:
                raise SessionMissing("Patient was not found in this session.")
            return self._patients[patient_id]

    def _summary(self, patient: RegisteredPatient) -> PatientSummary:
        snapshot = patient.snapshot()
        return PatientSummary(id=patient.id, display_name=f"{snapshot.given_names} {snapshot.family_name}",
                              laboratory_identifier=patient.laboratory_identifier, birth_date=patient.birth_date,
                              administrative_gender=patient.administrative_gender,
                              report_count=sum(report.draft.patient.id == patient.id for report in self._reports.values()))

    def search(self, query: str) -> list[PatientSummary]:
        with self._lock:
            needle = matching_name(query)
            def matches(patient: RegisteredPatient) -> bool:
                summary = self._summary(patient)
                values = (summary.display_name, f"{patient.first_name} {patient.last_name}",
                          patient.laboratory_identifier,
                          patient.birth_date.isoformat(), *(item.value for item in patient.external_identifiers),
                          *(f"{item.system}|{item.value}" for item in patient.external_identifiers))
                return any(needle in matching_name(value) for value in values)
            return [self._summary(patient) for patient in self._patients.values() if matches(patient)]

    def _check_matches(self, details: PatientDetails, confirmed: tuple[UUID, ...], exclude: UUID | None = None):
        matches = [self._summary(patient) for patient in self._patients.values()
                   if patient.id != exclude and identity(patient) == identity(details)]
        if matches and not {item.id for item in matches}.issubset(confirmed):
            raise PatientMatches(matches)

    def register(self, request: RegisterPatient) -> RegisteredPatient:
        with self._lock:
            if replay := self._registrations.get(request.request_id):
                if replay[0] != request:
                    raise SessionConflict("Registration request was already used.")
                return self.patient(replay[1])
            self._check_matches(request, request.confirmed_matches)
            now = datetime.now(timezone.utc)
            patient = RegisteredPatient(**request.model_dump(exclude={"request_id", "confirmed_matches"}),
                                        id=uuid4(), laboratory_identifier=self._laboratory_identifier(),
                                        created_at=now, modified_at=now, revision=1)
            self._patients[patient.id] = patient
            self._registrations[request.request_id] = (request, patient.id)
            return patient

    def update_patient(self, patient_id: UUID, request: UpdatePatient) -> RegisteredPatient:
        with self._lock:
            patient = self.patient(patient_id)
            if patient.revision != request.revision:
                raise SessionConflict("Patient details changed. Reopen the patient before saving.")
            if identity(patient) != identity(request):
                self._check_matches(request, request.confirmed_matches, patient_id)
            changes = request.model_dump(include=set(PatientDetails.model_fields), exclude_unset=True)
            data = {**patient.model_dump(), **changes}
            if all(getattr(patient, key) == getattr(request, key) for key in changes):
                return patient
            updated = RegisteredPatient.model_validate(
                {**data, "modified_at": datetime.now(timezone.utc), "revision": patient.revision + 1}
            )
            self._patients[patient_id] = updated
            return updated

    def _check_case(self, draft: ReportDraft):
        own_ids = {draft.id, draft.case.id, *(item.id for item in draft.case.specimens)}
        if own_ids.intersection(self._patients):
            raise SessionConflict("Report, case and specimen identities must be independent of patient identities.")
        if any(self._specimen_owners.get(item, draft.id) != draft.id for item in own_ids):
            raise SessionConflict("A specimen identity already belongs to another report.")
        for report in self._reports.values():
            other = report.draft
            if other.id == draft.id:
                continue
            if own_ids.intersection({other.id, other.case.id, *(item.id for item in other.case.specimens)}):
                raise SessionConflict("A case or specimen identity already belongs to another report.")
            if other.patient.id == draft.patient.id and other.case.accession_number.strip() == draft.case.accession_number.strip():
                raise SessionConflict("This accession already belongs to another case for this patient.")

    def _insert_report(self, draft: ReportDraft) -> StoredReport:
        self._check_case(draft)
        now = datetime.now(timezone.utc)
        record = StoredReport(draft=draft, revision=1, created_at=now, modified_at=now)
        self._reports[draft.id] = record
        self._remember_specimen_owners(draft)
        return record

    def _remember_specimen_owners(self, draft: ReportDraft):
        for specimen in draft.case.specimens:
            self._specimen_owners[specimen.id] = draft.id

    def create_report(self, request: CreateReport) -> StoredReport:
        with self._lock:
            if replay := self._creations.get(request.request_id):
                if replay[0] != request:
                    raise SessionConflict("Report creation request was already used.")
                return self.report(replay[1])
            patient = self.patient(request.patient_id)
            draft = ReportDraft(id=uuid4(), patient=patient.snapshot(),
                                case=DraftCase(id=uuid4(), accession_number=request.accession_number,
                                               specimens=(DraftSpecimen(id=uuid4(), identifier=request.specimen_identifier),)))
            record = self._insert_report(draft)
            self._creations[request.request_id] = (request, draft.id)
            return record

    def report(self, report_id: UUID) -> StoredReport:
        with self._lock:
            if report_id not in self._reports:
                raise SessionMissing("Report was not found in this session.")
            record = self._reports[report_id]
            return record.model_copy(update={"draft": record.draft.model_copy(
                update={"patient": self.patient(record.draft.patient.id).snapshot()}
            )}, deep=True)

    def reports(self, patient_id: UUID) -> list[ReportSummary]:
        with self._lock:
            self.patient(patient_id)
            return [ReportSummary(id=draft.id, accession_number=draft.case.accession_number,
                                  report_date=draft.report_date, created_at=record.created_at,
                                  specimen_names=tuple(item.specimen_name or item.identifier for item in draft.case.specimens),
                                  reporting_pathologist=draft.reporting_pathologist)
                    for record in self._reports.values() if (draft := record.draft).patient.id == patient_id]

    def save_report(self, report_id: UUID, request: SaveReport) -> StoredReport:
        with self._lock:
            record = self.report(report_id)
            draft = request.draft
            if (draft.id, draft.patient.id, draft.case.id) != (report_id, record.draft.patient.id, record.draft.case.id):
                raise SessionConflict("A report cannot be reassigned to another patient or case.")
            if record.revision != request.revision:
                raise SessionConflict("The report changed. Reopen it before saving.")
            self._check_case(draft)
            draft = draft.model_copy(update={"patient": record.draft.patient, "is_example": record.draft.is_example}, deep=True)
            self._reports[report_id] = record.model_copy(
                update={"draft": draft, "revision": record.revision + 1,
                        "modified_at": datetime.now(timezone.utc)}
            )
            self._remember_specimen_owners(draft)
            return self.report(report_id)

    def example(self, draft: ReportDraft) -> StoredReport:
        with self._lock:
            source = draft.patient
            now = datetime.now(timezone.utc)
            patient = RegisteredPatient(
                id=source.id, laboratory_identifier=self._laboratory_identifier(),
                first_name=source.given_names, last_name=source.family_name, birth_date=source.birth_date,
                external_identifiers=tuple(PatientIdentifier(**item.model_dump()) for item in source.identifiers),
                administrative_gender=source.administrative_gender,
                created_at=now, modified_at=now, revision=1,
            )
            self._patients[patient.id] = patient
            return self._insert_report(draft.model_copy(update={"patient": patient.snapshot()}))
```

### Legacy diagnosis formatting helper

**Source** [`pathodesk/diagnosis.py`](pathodesk/diagnosis.py#L1)

```python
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
```

## 5. Complete Python working draft models

The selected-case draft accepts incomplete clinical data while validating structure. UUIDs are required even when display labels and findings are empty. Dates retain strict calendar semantics, the raw finalization value retains its original representation, and contribution checks are independent of whether a template definition is installed.

**Source** [`pathodesk/drafts.py`](pathodesk/drafts.py#L1)

```python
"""Stateless working-draft contract, separate from clinical report validation."""

import re
from datetime import date
from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import AwareDatetime, BeforeValidator, Field, StrictBool, StrictStr, StringConstraints, TypeAdapter
from pydantic import field_validator, model_validator

from .diagnosis import append_specimen_diagnosis, specimen_key
from .models import REPORT_TEXT, AdministrativeSex, PatientIdentifier, RecordModel
from .templates import ElementId, OutputMode, TemplateSection


def _calendar_date(value: object) -> object:
    if type(value) is date or isinstance(value, str) and re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value):
        return value
    raise ValueError("use an ISO calendar date (YYYY-MM-DD)")


CalendarDate = Annotated[date, BeforeValidator(_calendar_date)]
OptionalFinding = Literal["immunohistochemistry", "special_stains", "molecular_studies"]
RecordedLabel = Annotated[str, StringConstraints(strict=True, min_length=1, pattern=r"^\S(?:[^\r\n]*\S)?$")]
TextOffset = Annotated[int, Field(strict=True, ge=0, le=9_007_199_254_740_991)]
AUTHORIZATION_TIME = TypeAdapter(AwareDatetime)


class DraftPatientIdentifier(PatientIdentifier):
    system: StrictStr
    value: StrictStr


class DraftPatient(RecordModel):
    id: UUID
    identifiers: tuple[DraftPatientIdentifier, ...] = ()
    given_names: StrictStr = ""
    family_name: StrictStr = ""
    birth_date: CalendarDate | None = None
    administrative_gender: AdministrativeSex | None = None


class DraftSpecimenSections(RecordModel):
    gross_description: StrictStr = ""
    microscopic_description: StrictStr = ""
    immunohistochemistry: StrictStr = ""
    special_stains: StrictStr = ""
    molecular_studies: StrictStr = ""


class DraftSpecimen(RecordModel):
    id: UUID
    identifier: StrictStr = ""
    specimen_name: StrictStr = ""
    collection_date: CalendarDate | None = None
    fixative_preservation: StrictStr | None = None
    template_specimen_name: StrictStr | None = None
    specimen_type: StrictStr | None = None
    anatomical_source: StrictStr | None = None
    sections: DraftSpecimenSections = Field(default_factory=DraftSpecimenSections)
    expanded_findings: tuple[OptionalFinding, ...] = ()
    findings_review_required: StrictBool = False


class DraftCase(RecordModel):
    id: UUID
    accession_number: StrictStr = ""
    requesting_service: StrictStr | None = None
    requesting_physician: StrictStr | None = None
    date_received: CalendarDate | None = None
    specimens: tuple[DraftSpecimen, ...] = ()


class DraftReportSections(RecordModel):
    diagnosis: StrictStr = ""
    clinical_information: StrictStr = ""
    comments: StrictStr = ""


class DraftChoice(RecordModel):
    choices: tuple[StrictStr | None, ...]
    other: StrictStr


DraftTemplateInput = StrictStr | tuple[StrictStr, ...] | DraftChoice


class DraftIntactLocation(RecordModel):
    kind: Literal["intact"]
    start: TextOffset
    end: TextOffset

    @model_validator(mode="after")
    def validate_order(self) -> Self:
        if self.end < self.start:
            raise ValueError("contribution end cannot precede start")
        return self


class DraftUnavailableLocation(RecordModel):
    kind: Literal["changed", "deleted"]


class DraftReportOwner(RecordModel):
    scope: Literal["report"]


class DraftSpecimenOwner(RecordModel):
    scope: Literal["specimen"]
    specimen_id: UUID


class DraftTemplateContext(RecordModel):
    specimen_id: UUID
    specimen_identifier: StrictStr
    catalog_name: RecordedLabel
    specimen_type: StrictStr | None
    anatomical_source: StrictStr | None


class DraftTemplateContribution(RecordModel):
    id: UUID
    report_id: UUID
    template_id: ElementId
    template_version: RecordedLabel
    section: TemplateSection
    owner: Annotated[DraftReportOwner | DraftSpecimenOwner, Field(discriminator="scope")]
    context: DraftTemplateContext
    optional: tuple[StrictStr, ...]
    inputs: dict[StrictStr, DraftTemplateInput]
    mode: OutputMode
    generated_text: StrictStr
    inserted_text: StrictStr
    location: Annotated[DraftIntactLocation | DraftUnavailableLocation, Field(discriminator="kind")]


class ReportDraft(RecordModel):
    id: UUID
    patient: DraftPatient
    case: DraftCase
    reporting_pathologist: StrictStr = ""
    pathologist_title: StrictStr | None = None
    report_date: CalendarDate | None = None
    signature: StrictStr | None = None
    finalized_at: StrictStr | None = None
    sections: DraftReportSections = Field(default_factory=DraftReportSections)
    template_contributions: tuple[DraftTemplateContribution, ...] = ()
    diagnosis_review_required: StrictBool = False
    is_example: StrictBool = False

    @model_validator(mode="before")
    @classmethod
    def migrate_specimen_diagnoses(cls, value: object) -> object:
        if not isinstance(value, dict) or not isinstance(case := value.get("case"), dict):
            return value
        specimens = case.get("specimens", ())
        contributions = value.get("template_contributions", ())
        sections = value.get("sections", {})
        if not isinstance(specimens, (tuple, list)) or not isinstance(contributions, (tuple, list)) or not isinstance(sections, dict):
            return value
        current = sections.get("diagnosis", "")
        if not isinstance(current, str):
            return value
        migrated_specimens = []
        segments = {}
        live_ids = {specimen_key(item.get("id")) for item in specimens if isinstance(item, dict)} - {None}
        labels = [str(item.get("identifier", "")).strip() for item in specimens if isinstance(item, dict)]
        changed = False
        for index, specimen in enumerate(specimens, 1):
            if isinstance(specimen, dict) and isinstance(local := specimen.get("sections"), dict) and "diagnosis" in local:
                local = dict(local)
                legacy = local.pop("diagnosis")
                if not isinstance(legacy, str):
                    raise ValueError("legacy specimen Diagnosis must be text")
                if REPORT_TEXT.validate_python(legacy) is not None:
                    label = str(specimen.get("identifier", "")).strip()
                    if not label or labels.count(label) > 1:
                        label = f"{label} (original position {index})".strip()
                    current = append_specimen_diagnosis(current, specimen, legacy, label)
                    original = legacy.encode("utf-16-le", errors="surrogatepass")
                    offset = (len(current.encode("utf-16-le", errors="surrogatepass")) - len(original)) // 2
                    segments[specimen_key(specimen.get("id"))] = (offset, original)
                specimen = {**specimen, "sections": local}
                changed = True
            migrated_specimens.append(specimen)
        migrated_contributions = []
        for entry in contributions:
            if isinstance(entry, dict) and entry.get("section") == "diagnosis":
                owner = entry.get("owner")
                context = entry.get("context")
                if (isinstance(owner, dict) and owner.keys() == {"scope", "specimen_id"}
                        and owner["scope"] == "specimen" and isinstance(context, dict)
                        and (key := specimen_key(owner["specimen_id"])) in live_ids
                        and key == specimen_key(context.get("specimen_id"))):
                    location = entry.get("location")
                    if isinstance(location, dict) and location.get("kind") == "intact":
                        location = cls._migrate_diagnosis_location(location, entry.get("inserted_text"), segments.get(key))
                    entry = {**entry, "owner": {"scope": "report"}, "location": location}
                    changed = True
            migrated_contributions.append(entry)
        if not changed:
            return value
        return {**value, "case": {**case, "specimens": migrated_specimens},
                "sections": {**sections, "diagnosis": current}, "template_contributions": migrated_contributions}

    @staticmethod
    def _migrate_diagnosis_location(location: dict, inserted: object, segment: tuple[int, bytes] | None) -> dict:
        existing = DraftIntactLocation.model_validate(location)
        if segment is not None and isinstance(inserted, str) and inserted:
            offset, original = segment
            start, end = existing.start, existing.end
            if end * 2 <= len(original) and original[start * 2:end * 2] == inserted.encode("utf-16-le", errors="surrogatepass"):
                return {"kind": "intact", "start": offset + start, "end": offset + end}
        return {"kind": "changed"}

    @field_validator("finalized_at")
    @classmethod
    def validate_authorization_timestamp(cls, value: str | None) -> str | None:
        if value is not None:
            AUTHORIZATION_TIME.validate_python(value)
        return value

    @model_validator(mode="after")
    def validate_relationships(self) -> Self:
        specimens = {item.id: item for item in self.case.specimens}
        ids = {self.id, self.patient.id, self.case.id, *specimens}
        if len(ids) != 3 + len(self.case.specimens):
            raise ValueError("report, patient, case and specimen IDs must be distinct")
        contribution_ids = set()
        contribution_contexts = set()
        intact_ranges: dict[tuple[UUID | None, str], list[tuple[int, int]]] = {}
        for contribution in self.template_contributions:
            if contribution.id in contribution_ids:
                raise ValueError("template contribution IDs must be unique within the draft")
            contribution_ids.add(contribution.id)
            if contribution.report_id != self.id:
                raise ValueError("template contribution must belong to this report")
            key = (contribution.section, contribution.context.specimen_id, contribution.template_id)
            if key in contribution_contexts:
                raise ValueError("only one contribution per template, section and original specimen is allowed")
            contribution_contexts.add(key)
            report_wide = contribution.section in DraftReportSections.model_fields
            if isinstance(contribution.owner, DraftReportOwner):
                if not report_wide:
                    raise ValueError("report-owned contribution requires a report-wide section")
                sections = self.sections
            else:
                if report_wide:
                    raise ValueError("specimen-owned contribution requires a specimen section")
                specimen = specimens.get(contribution.owner.specimen_id)
                if specimen is None:
                    raise ValueError("specimen-owned contribution must reference a specimen in this case")
                if contribution.context.specimen_id != specimen.id:
                    raise ValueError("specimen-owned contribution context must refer to its owning specimen")
                sections = specimen.sections
            if isinstance(contribution.location, DraftIntactLocation):
                # Browser offsets count UTF-16 code units, including both halves of a surrogate pair.
                text = getattr(sections, contribution.section).encode("utf-16-le", errors="surrogatepass")
                start, end = contribution.location.start, contribution.location.end
                if end * 2 > len(text):
                    raise ValueError("contribution range is outside its report section")
                try:
                    inserted = text[start * 2:end * 2].decode("utf-16-le")
                except UnicodeDecodeError as exc:
                    raise ValueError("intact contribution range must not split a Unicode character") from exc
                if not inserted or inserted != contribution.inserted_text:
                    raise ValueError("intact contribution range must identify its nonempty inserted text")
                owner_id = None if report_wide else contribution.owner.specimen_id
                intact_ranges.setdefault((owner_id, contribution.section), []).append((start, end))
        for ranges in intact_ranges.values():
            end = 0
            for start, next_end in sorted(ranges):
                if start < end:
                    raise ValueError("intact contribution ranges overlap within their owning section")
                end = next_end
        return self
```

## 6. TypeScript data contracts

`Draft` is the active editor state. `SerializedReportDraft` is its wire contract. `ReportSnapshot` is the clinical request and canonical response shape. A draft can hold raw empty or whitespace-only data. Editable identity names and all identifier values are strings. Contribution input control state uses raw strings, arrays or choice objects before the dialog projects API selections. The API response types for report preview and template preview are included with the actual callers in Sections 9 and 11.

**Source** [`frontend/src/report.ts`](frontend/src/report.ts#L1)

```typescript
export const reportSections = {
  diagnosis: "Diagnosis",
  clinical_information: "Clinical information",
  comments: "Comments",
} as const;
export const specimenSections = {
  gross_description: "Gross description",
  microscopic_description: "Microscopic description",
  immunohistochemistry: "Immunohistochemistry",
  special_stains: "Special stains",
  molecular_studies: "Molecular studies",
} as const;

export type ReportSection = keyof typeof reportSections;
export type SpecimenSection = keyof typeof specimenSections;
export const optionalFindings = ["immunohistochemistry", "special_stains", "molecular_studies"] as const;
export type OptionalFinding = typeof optionalFindings[number];
export type Section = ReportSection | SpecimenSection;
export type TemplateSection = Exclude<Section, "special_stains" | "molecular_studies">;
export const sectionNames = { ...reportSections, ...specimenSections };

export type TemplateMode = "narrative" | "synoptic";
export type ChoiceInput = { choices: (string | null)[]; other: string };
export type TemplateInput = string | string[] | ChoiceInput;
export type TemplateForm = {
  templateId: string;
  templateVersion: string;
  optional: string[];
  inputs: Record<string, TemplateInput>;
  mode: TemplateMode;
  generatedText: string;
  insertedText: string;
};
export type TemplateOwner = { scope: "report" } | { scope: "specimen"; specimenId: string };
export type TemplateContext = {
  specimenId: string;
  specimenIdentifier: string;
  catalogName: string;
  specimenType: string | null;
  anatomicalSource: string | null;
};
export type TemplateContribution = TemplateForm & {
  id: string;
  reportId: string;
  section: TemplateSection;
  owner: TemplateOwner;
  context: TemplateContext;
  location: ContributionLocation;
};
export type TemplateCommit = {
  form: TemplateForm;
  contributionId?: string;
  context: TemplateContext;
  expectedText: string;
  placement: "append" | "replace" | "update" | TextRange;
};

export type Identifier = { system: string; value: string };
const hospitalIdentifierSystem = "https://pathodesk.example/mrn";
export const laboratoryIdentifierSystem = "https://pathodesk.example/laboratory-patient";

function primaryIdentifierIndex(identifiers: Identifier[]): number {
  const laboratory = identifiers.findIndex(item => item.system === laboratoryIdentifierSystem);
  if (laboratory >= 0) return laboratory;
  const preferred = identifiers.findIndex(item => item.system === hospitalIdentifierSystem);
  return preferred >= 0 ? preferred : 0;
}

export function primaryPatientIdentifier(draft: { identifiers: Identifier[] }): Identifier | undefined {
  return draft.identifiers[primaryIdentifierIndex(draft.identifiers)];
}

export function updatePrimaryPatientIdentifier(draft: Draft, value: string): Draft {
  const identifiers = [...draft.identifiers];
  const index = primaryIdentifierIndex(identifiers);
  identifiers[index] = { system: identifiers[index]?.system ?? hospitalIdentifierSystem, value };
  return { ...draft, identifiers };
}
export const administrativeSexLabels = { female: "Female", male: "Male", other: "Other", unknown: "Unknown" } as const;
export type AdministrativeSex = keyof typeof administrativeSexLabels;
export type SpecimenName = { name: string; specimen_type: string | null; anatomical_source: string | null };
export type Specimen = {
  id: string;
  identifier: string;
  collection_date: string;
  specimen_name: string;
  template_specimen_name: string | null;
  specimen_type: string | null;
  anatomical_source: string | null;
  fixative_preservation?: string | null;
  expandedFindings?: OptionalFinding[];
  findingsReviewRequired?: boolean;
  sections: Record<SpecimenSection, string>;
};

export type SpecimenIdentity = Pick<Specimen, "specimen_name" | "template_specimen_name" | "specimen_type" | "anatomical_source">;

export function normalizedSpecimenName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

export function specimenIdentityChanged(previous: SpecimenIdentity, next: SpecimenIdentity): boolean {
  if (previous.template_specimen_name !== next.template_specimen_name ||
      previous.specimen_type !== next.specimen_type || previous.anatomical_source !== next.anatomical_source) return true;
  return !next.template_specimen_name &&
    normalizedSpecimenName(previous.specimen_name) !== normalizedSpecimenName(next.specimen_name);
}

export function matchesTemplateContext(specimen: Specimen | undefined, context: TemplateContext): boolean {
  return specimen?.id === context.specimenId && specimen.template_specimen_name === context.catalogName
    && specimen.specimen_type === context.specimenType && specimen.anatomical_source === context.anatomicalSource;
}

export function hasSpecimenFindings(draft: Draft, specimen: Specimen): boolean {
  return Object.values(specimen.sections).some(text => Boolean(text.trim())) ||
    draft.templateContributions.some(item => item.owner.scope === "specimen" && item.owner.specimenId === specimen.id);
}
export type Draft = {
  diagnosisReviewRequired?: boolean;
  reportId: string;
  patientId: string;
  identifiers: Identifier[];
  givenNames: string;
  familyName: string;
  birthDate: string;
  sex: AdministrativeSex | null;
  caseId: string;
  accession: string;
  requestingService?: string;
  requestingPhysician?: string;
  dateReceived?: string;
  specimens: Specimen[];
  sections: Record<ReportSection, string>;
  templateContributions: TemplateContribution[];
  pathologist: string;
  pathologistTitle?: string | null;
  reportDate?: string | null;
  signature?: string | null;
  finalizedAt?: string | null;
  example: boolean;
};
export type NewDraft = {
  report_id: string;
  patient_id: string;
  patient_identifier: Identifier;
  case_id: string;
  accession_number: string;
  specimen_id: string;
  specimen_identifier: string;
};
```

**Source** [`frontend/src/report.ts`](frontend/src/report.ts#L190)

```typescript
export type ReportSnapshot = {
  id: string;
  patient: {
    id: string; identifiers: Identifier[]; given_names: string; family_name: string; birth_date: string | null;
    administrative_gender: AdministrativeSex | null;
    cases: { id: string; accession_number: string; requesting_service?: string | null;
      requesting_physician?: string | null; date_received?: string | null;
      specimens: (Omit<Specimen, "sections" | "expandedFindings" | "findingsReviewRequired" | "collection_date" | "specimen_name"> &
        { collection_date: string | null; specimen_name: string | null })[];
    }[];
  };
  case_id: string;
  reporting_pathologist: string;
  pathologist_title?: string | null;
  report_date?: string | null;
  signature?: string | null;
  finalized_at?: string | null;
  specimen_findings: ({ specimen_id: string } & Partial<Record<OptionalFinding, string | null>>
    & Record<Exclude<SpecimenSection, OptionalFinding>, string | null>)[];
} & Record<ReportSection, string | null>;
```

**Source** [`frontend/src/draftSerialization.ts`](frontend/src/draftSerialization.ts#L1)

```typescript
import type {
  ReportSection, Draft, Identifier, Specimen, TemplateContribution,
} from "./report";

export type SerializedTemplateContribution = Pick<TemplateContribution, "section" | "optional" | "inputs" | "mode" | "location"> & {
  id: string;
  report_id: string;
  template_id: string;
  template_version: string;
  owner: { scope: "report" } | { scope: "specimen"; specimen_id: string };
  context: {
    specimen_id: string; specimen_identifier: string; catalog_name: string;
    specimen_type: string | null; anatomical_source: string | null;
  };
  generated_text: string;
  inserted_text: string;
};

export type SerializedSpecimen = Omit<Specimen, "collection_date" | "expandedFindings" | "findingsReviewRequired"> & {
  collection_date: string | null;
  expanded_findings: NonNullable<Specimen["expandedFindings"]>;
  findings_review_required?: boolean;
};

export type SerializedReportDraft = {
  id: string;
  patient: {
    id: string;
    identifiers: Identifier[];
    given_names: string;
    family_name: string;
    birth_date: string | null;
    administrative_gender: Draft["sex"];
  };
  case: {
    id: string;
    accession_number: string;
    requesting_service: string | null;
    requesting_physician: string | null;
    date_received: string | null;
    specimens: SerializedSpecimen[];
  };
  reporting_pathologist: string;
  pathologist_title: string | null;
  report_date: string | null;
  signature: string | null;
  finalized_at: string | null;
  sections: Record<ReportSection, string>;
  diagnosis_review_required: boolean;
  template_contributions: SerializedTemplateContribution[];
  is_example: boolean;
};
```

### Patient workflow types and interfaces

**Source** [`frontend/src/Patients.tsx`](frontend/src/Patients.tsx#L1)

```tsx
import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, ApiError, errorMessage, post, put } from "./api";
import type { SerializedReportDraft } from "./draftSerialization";
import { administrativeSexLabels, type AdministrativeSex, type Identifier } from "./report";
import { ErrorText, Field, Modal } from "./ui";

const demographics = [
  ["street_address", "Street address"], ["address_line_2", "Additional address line"],
  ["postal_code", "Postal code"], ["city", "City"], ["region", "State, region or province"],
  ["country", "Country"], ["telephone", "Telephone"], ["email", "Email"],
] as const;

export type PatientRecord = {
  id: string; laboratory_identifier: string; first_name: string; middle_names: string | null;
  last_name: string; birth_date: string; administrative_gender: AdministrativeSex | null;
  external_identifiers: Identifier[]; comments: string | null;
  revision: number; created_at: string; modified_at: string;
} & Record<typeof demographics[number][0], string | null>;

type PatientSummary = {
  id: string; display_name: string; laboratory_identifier: string; birth_date: string;
  administrative_gender: AdministrativeSex | null; report_count: number;
};

export type ReportSummary = {
  id: string; accession_number: string; report_date: string | null; created_at: string;
  specimen_names: string[]; reporting_pathologist: string;
};

export type StoredReport = { draft: SerializedReportDraft; revision: number; created_at: string; modified_at: string };

export function patientName(patient: PatientRecord): string {
  return [patient.first_name, patient.middle_names, patient.last_name].filter(part => part?.trim()).join(" ");
}

function displayDate(date: string): string {
  return date.slice(0, 10).split("-").reverse().join("/");
}

function PatientMatchesList({ patients, select, disabled }: {
  patients: PatientSummary[]; select: (id: string) => void; disabled?: boolean;
}) {
  return <ul className="patient-results">{patients.map(patient => <li key={patient.id}>
    <button type="button" className="button secondary" disabled={disabled} onClick={() => select(patient.id)}>{patient.display_name}</button>
    <p>{patient.laboratory_identifier} · {displayDate(patient.birth_date)}
      {patient.administrative_gender && ` · ${administrativeSexLabels[patient.administrative_gender]}`}
      { ` · ${patient.report_count} ${patient.report_count === 1 ? "report" : "reports"}` }</p>
  </li>)}</ul>;
}

export function PatientSearch({ select, register }: { select: (id: string) => void; register: () => void }) {
  const [submitted, setSubmitted] = useState({ query: "" });
  const [patients, setPatients] = useState<PatientSummary[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setPatients(null);
    setError("");
    api<PatientSummary[]>(`/patients?${new URLSearchParams({ q: submitted.query })}`, { signal: controller.signal })
      .then(items => { if (!controller.signal.aborted) setPatients(items); })
      .catch(cause => { if (!controller.signal.aborted) setError(errorMessage(cause)); });
    return () => controller.abort();
  }, [submitted]);

  return <section className="panel patient-panel" aria-label="Patient search">
    <form className="form-stack" onSubmit={event => {
      event.preventDefault();
      setSubmitted({ query: String(new FormData(event.currentTarget).get("query") ?? "") });
    }}>
      <Field label="Search patients"><input name="query" type="search" placeholder="Name, identifier or date of birth (YYYY-MM-DD)" /></Field>
      <div className="workspace-actions"><button className="button primary">Search</button>
        <button className="button secondary" type="button" onClick={register}>Register new patient</button></div>
    </form>
    <ErrorText message={error} />
    {!patients && !error && <p role="status">Searching patients…</p>}
    {patients?.length === 0 && <p role="status">No matching patients.</p>}
    {patients && <PatientMatchesList patients={patients} select={select} />}
  </section>;
}

export function PatientRecordView({ patient, reports, edit, create, open, back }: {
  patient: PatientRecord; reports: ReportSummary[]; edit: () => void; create: () => void;
  open: (id: string) => void; back: () => void;
}) {
  const detail = [[ "Patient identifier", patient.laboratory_identifier ], ["Date of birth", displayDate(patient.birth_date)],
    ["Sex (administrative)", patient.administrative_gender && administrativeSexLabels[patient.administrative_gender]],
    ...demographics.map(([key, label]) => [label, patient[key]]), ["Patient comments", patient.comments]];
  return <div className="form-stack">
    <section className="panel patient-panel" aria-label="Patient details">
      <div className="workspace-actions"><button type="button" className="button secondary" onClick={back}>Back to patient search</button>
        <button type="button" className="button secondary" onClick={edit}>Edit patient details</button>
        <button type="button" className="button primary" onClick={create}>Create new report</button></div>
      <dl className="patient-details">{detail.map(([label, value]) => value && <div key={label}>
        <dt>{label}</dt><dd>{value}</dd></div>)}
        {patient.external_identifiers.map(item => <div key={JSON.stringify([item.system, item.value])}>
          <dt>External identifier · {item.system}</dt><dd>{item.value}</dd></div>)}
      </dl>
    </section>
    <section className="panel patient-panel" aria-label="Pathology reports">
      <h2>Pathology reports</h2>
      {reports.length === 0 && <p>No reports for this patient.</p>}
      <ul className="patient-results">{reports.map(report => <li key={report.id}>
        <button type="button" className="button secondary" onClick={() => open(report.id)}>Open report {report.accession_number}</button>
        <p>{displayDate(report.report_date ?? report.created_at)}
          {report.specimen_names.length > 0 && ` · ${report.specimen_names.join(", ")}`}
          {report.reporting_pathologist && ` · ${report.reporting_pathologist}`}</p>
      </li>)}</ul>
    </section>
  </div>;
}

export function PatientForm({ patient, close, saved, select }: {
  patient?: PatientRecord; close: () => void; saved: (id: string) => void; select: (id: string) => void;
}) {
  const [identifiers, setIdentifiers] = useState(() => (patient?.external_identifiers ?? [])
    .map(item => ({ ...item, key: crypto.randomUUID() })));
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [matches, setMatches] = useState<PatientSummary[]>([]);
  const requestId = useRef(crypto.randomUUID());
  const submitting = useRef(false);

  function changed() {
    setDirty(true);
    setMatches([]);
    setError("");
  }

  function cancel() {
    if (!pending && (!dirty || window.confirm("Discard unsaved patient details?"))) close();
  }

  useEffect(() => {
    if (!dirty) return;
    function warn(event: BeforeUnloadEvent) { event.preventDefault(); event.returnValue = ""; }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const confirming = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "distinct";
    const payload = {
      ...values, middle_names: values.middle_names || null, administrative_gender: values.administrative_gender || null,
      comments: values.comments || null, external_identifiers: identifiers.map(({ system, value }) => ({ system, value })),
      confirmed_matches: confirming ? matches.map(match => match.id) : [],
      ...Object.fromEntries(demographics.map(([key]) => [key, String(values[key] ?? "").trim() ? values[key] : null])),
    };
    submitting.current = true;
    setPending(true);
    setError("");
    try {
      const record = patient
        ? await put<PatientRecord>(`/patients/${patient.id}`, { ...payload, revision: patient.revision })
        : await post<PatientRecord>("/patients", { ...payload, request_id: requestId.current });
      saved(record.id);
    } catch (cause) {
      const detail = cause instanceof ApiError ? cause.detail as { code?: string; matches?: PatientSummary[] } : null;
      if (detail?.code === "potential_duplicates" && detail.matches) setMatches(detail.matches);
      else setError(errorMessage(cause));
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  function identifierChange(key: string, field: keyof Identifier, value: string) {
    setIdentifiers(previous => previous.map(item => item.key === key ? { ...item, [field]: value } : item));
    changed();
  }

  return <Modal title={patient ? "Edit patient details" : "Register patient"} close={cancel} size="preview-modal">
    <form onSubmit={submit} onChange={changed}>
      <div className="modal-scroll form-stack">
        <fieldset disabled={pending} className="patient-fields form-stack">
          <legend>Patient identity</legend>
          <Field label="First name"><input name="first_name" required defaultValue={patient?.first_name} /></Field>
          <Field label="Middle names"><input name="middle_names" defaultValue={patient?.middle_names ?? ""} /></Field>
          <Field label="Last name"><input name="last_name" required defaultValue={patient?.last_name} /></Field>
          <Field label="Date of birth"><input name="birth_date" type="date" required defaultValue={patient?.birth_date} /></Field>
          <Field label="Sex (administrative)"><select name="administrative_gender" defaultValue={patient?.administrative_gender ?? ""}>
            <option value="">Unspecified</option>
            {Object.entries(administrativeSexLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
          </select></Field>
          <p className="fine-print">First name, last name and date of birth are required.</p>
        </fieldset>
        <fieldset className="patient-fields form-stack" disabled={pending}>
          <legend>External identifiers</legend>
          {identifiers.map((item, index) => <div className="form-stack" key={item.key}>
            <Field label={`Identifier namespace ${index + 1}`}><input placeholder="urn:example:referrer" required
              value={item.system} onChange={event => identifierChange(item.key, "system", event.target.value)} /></Field>
            <Field label={`External identifier ${index + 1}`}><input required value={item.value}
              onChange={event => identifierChange(item.key, "value", event.target.value)} /></Field>
            <button type="button" className="button secondary" onClick={() => {
              setIdentifiers(previous => previous.filter(entry => entry.key !== item.key)); changed();
            }}>Remove external identifier {index + 1}</button>
          </div>)}
          <button type="button" className="button secondary" onClick={() => {
            setIdentifiers(previous => [...previous, { key: crypto.randomUUID(), system: "", value: "" }]); changed();
          }}>Add external identifier</button>
        </fieldset>
        <details><summary>Additional demographics</summary>
          <fieldset className="patient-fields form-stack" disabled={pending}>
            {demographics.map(([key, label]) => <Field label={label} key={key}><input name={key}
              type={key === "email" ? "email" : key === "telephone" ? "tel" : "text"}
              defaultValue={patient?.[key] ?? ""} /></Field>)}
          </fieldset>
        </details>
        <Field label="Patient comments"><textarea name="comments" disabled={pending} rows={3} defaultValue={patient?.comments ?? ""} /></Field>
        <ErrorText message={error} />
        {matches.length > 0 && <section className="form-stack" aria-label="Potential duplicates">
          <p role="alert">Potential duplicate. Review the matching records before proceeding.</p>
          <PatientMatchesList patients={matches} select={select} disabled={pending} />
        </section>}
      </div>
      <footer className="modal-footer">
        <button type="button" className="button secondary" onClick={cancel} disabled={pending}>Cancel</button>
        <button className="button primary" disabled={pending}>{patient ? "Save patient details" : "Register patient"}</button>
        {matches.length > 0 && <button className="button secondary" value="distinct" disabled={pending}>
          Confirm this is a different person
        </button>}
      </footer>
    </form>
  </Modal>;
}
```

## 7. Serialization, restoration and identity allocation

`serializeDraft` emits one case plus all identifiers, raw sections, optional expansion and specimen review. `restoreDraft` consumes the server-validated wire contract. It maps missing dates to editor empty strings and nullable case labels to empty controls via the existing component defaults, and allocates no UUIDs. The backend remains the structural trust boundary. `reportSnapshot` creates a separate clinical projection and excludes draft-only metadata. `exampleDraft` selects the report's case and joins specimen findings by UUID. This is a clinical projection into a fresh editor draft, so it cannot reconstruct forms that were absent from the source report.

Report creation reuses the registered patient UUID, creates a separate case and report and allocates an initial specimen ID. Added specimens receive a browser-generated UUID whose ownership is checked on save. Saved draft patient snapshots are regenerated from canonical records on retrieval and save. First and optional middle names project into given_names and last name projects into family_name. The original legacy combined given name stays intact. The laboratory identifier is primary, followed by legacy fallback only where applicable. Address, contact data and patient comments are excluded from projections.

**Source** [`frontend/src/draftSerialization.ts`](frontend/src/draftSerialization.ts#L54)

```typescript
export function serializeDraft(draft: Draft): SerializedReportDraft {
  return {
    id: draft.reportId,
    patient: {
      id: draft.patientId, identifiers: draft.identifiers.map(item => ({ ...item })),
      given_names: draft.givenNames, family_name: draft.familyName, birth_date: draft.birthDate || null,
      administrative_gender: draft.sex,
    },
    case: {
      id: draft.caseId, accession_number: draft.accession,
      requesting_service: draft.requestingService ?? null, requesting_physician: draft.requestingPhysician ?? null,
      date_received: draft.dateReceived || null,
      specimens: draft.specimens.map(({ expandedFindings, findingsReviewRequired, collection_date, sections, ...specimen }) => ({
        ...specimen, fixative_preservation: specimen.fixative_preservation ?? null,
        findings_review_required: findingsReviewRequired ?? false,
        sections: { ...sections }, collection_date: collection_date || null, expanded_findings: [...(expandedFindings ?? [])],
      })),
    },
    reporting_pathologist: draft.pathologist, pathologist_title: draft.pathologistTitle ?? null,
    report_date: draft.reportDate || null, signature: draft.signature ?? null, finalized_at: draft.finalizedAt ?? null,
    sections: { ...draft.sections },
    diagnosis_review_required: draft.diagnosisReviewRequired ?? false,
    template_contributions: draft.templateContributions.map(({ reportId, templateId, templateVersion, owner, context, generatedText, insertedText, ...form }) => ({
      ...structuredClone(form), report_id: reportId, template_id: templateId, template_version: templateVersion,
      owner: owner.scope === "report" ? { scope: "report" } : { scope: "specimen", specimen_id: owner.specimenId },
      context: { specimen_id: context.specimenId, specimen_identifier: context.specimenIdentifier,
        catalog_name: context.catalogName, specimen_type: context.specimenType, anatomical_source: context.anatomicalSource },
      generated_text: generatedText, inserted_text: insertedText,
    })),
    is_example: draft.example,
  };
}

export function restoreDraft(saved: SerializedReportDraft): Draft {
  for (const specimen of saved.case.specimens) {
    if (specimen.findings_review_required !== undefined && typeof specimen.findings_review_required !== "boolean") {
      throw new Error("Cannot restore an invalid specimen findings review requirement.");
    }
  }
  const contributionIds = new Set<string>();
  for (const contribution of saved.template_contributions) {
    const id = typeof contribution.id === "string" ? contribution.id.toLowerCase() : "";
    if (!id || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id) || contributionIds.has(id)) {
      throw new Error("Cannot restore a draft with missing, malformed or duplicate template contribution IDs.");
    }
    if (typeof contribution.template_version !== "string" || !contribution.template_version.trim()) {
      throw new Error("Cannot restore a template contribution without a recorded version.");
    }
    contributionIds.add(id);
  }
  return {
    reportId: saved.id, patientId: saved.patient.id, identifiers: saved.patient.identifiers.map(item => ({ ...item })),
    givenNames: saved.patient.given_names, familyName: saved.patient.family_name, birthDate: saved.patient.birth_date ?? "",
    sex: saved.patient.administrative_gender, caseId: saved.case.id, accession: saved.case.accession_number,
    requestingService: saved.case.requesting_service ?? undefined,
    requestingPhysician: saved.case.requesting_physician ?? undefined, dateReceived: saved.case.date_received ?? "",
    specimens: saved.case.specimens.map(({ expanded_findings, findings_review_required, collection_date, sections, ...specimen }) => ({
      ...specimen, sections: { ...sections }, collection_date: collection_date ?? "", expandedFindings: [...expanded_findings],
      findingsReviewRequired: findings_review_required ?? false,
    })),
    pathologist: saved.reporting_pathologist, pathologistTitle: saved.pathologist_title,
    reportDate: saved.report_date, signature: saved.signature, finalizedAt: saved.finalized_at,
    sections: { ...saved.sections },
    diagnosisReviewRequired: saved.diagnosis_review_required,
    templateContributions: saved.template_contributions.map(({ report_id, template_id, template_version, owner, context, generated_text, inserted_text, ...form }) => ({
      ...structuredClone(form), reportId: report_id, templateId: template_id, templateVersion: template_version,
      owner: owner.scope === "report" ? { scope: "report" } : { scope: "specimen", specimenId: owner.specimen_id },
      context: { specimenId: context.specimen_id, specimenIdentifier: context.specimen_identifier,
        catalogName: context.catalog_name, specimenType: context.specimen_type, anatomicalSource: context.anatomical_source },
      generatedText: generated_text, insertedText: inserted_text,
    })),
    example: saved.is_example,
  };
}
```

**Source** [`frontend/src/report.ts`](frontend/src/report.ts#L152)

```typescript
export function blankSpecimen(id: string, identifier: string): Specimen {
  return {
    id, identifier, collection_date: "", specimen_name: "", template_specimen_name: null,
    specimen_type: null, anatomical_source: null,
    sections: { gross_description: "", microscopic_description: "", immunohistochemistry: "",
      special_stains: "", molecular_studies: "" },
  };
}

export function changeDraftSpecimen(draft: Draft, specimenId: string, action: "reset" | "remove"): Draft {
  const specimen = draft.specimens.find(item => item.id === specimenId);
  if (!specimen) return draft;
  return {
    ...draft,
    diagnosisReviewRequired: reportTextOrNull(draft.sections.diagnosis) !== null &&
      (Boolean(draft.diagnosisReviewRequired) || action === "remove" || hasSpecimenFindings(draft, specimen)),
    specimens: action === "remove"
      ? draft.specimens.filter(item => item.id !== specimenId)
      : draft.specimens.map(item => item.id === specimenId
        ? { ...item, expandedFindings: [], findingsReviewRequired: false,
          sections: blankSpecimen(item.id, item.identifier).sections } : item),
    templateContributions: draft.templateContributions.filter(item =>
      item.owner.scope === "report" || item.owner.specimenId !== specimenId),
  };
}

export function emptyDraft(data: NewDraft): Draft {
  return {
    reportId: data.report_id, patientId: data.patient_id, identifiers: [data.patient_identifier],
    givenNames: "", familyName: "", birthDate: "", sex: null,
    caseId: data.case_id, accession: data.accession_number,
    specimens: [blankSpecimen(data.specimen_id, data.specimen_identifier)],
    sections: { diagnosis: "", clinical_information: "", comments: "" },
    templateContributions: [],
    pathologist: "", example: false,
  };
}
```

**Source** [`frontend/src/report.ts`](frontend/src/report.ts#L211)

```typescript
const omittedIfBlank = (value: string) => value.trim() ? value : null;

// Match Python's whitespace set and the browser's standalone BOM handling.
export function reportTextOrNull(value?: string | null): string | null {
  return value == null || /^[\p{White_Space}\x1c-\x1f\uFEFF]*$/u.test(value) ? null : value;
}

export function reportSnapshot(draft: Draft): ReportSnapshot {
  return {
    id: draft.reportId,
    patient: {
      id: draft.patientId,
      identifiers: draft.identifiers.map(item => ({ ...item })),
      given_names: draft.givenNames,
      family_name: draft.familyName,
      birth_date: draft.birthDate || null,
      administrative_gender: draft.sex,
      cases: [{
        id: draft.caseId, accession_number: draft.accession,
        requesting_service: omittedIfBlank(draft.requestingService ?? ""),
        requesting_physician: omittedIfBlank(draft.requestingPhysician ?? ""),
        date_received: draft.dateReceived || null,
        specimens: draft.specimens.map(({ sections, expandedFindings, findingsReviewRequired, ...specimen }) => ({
          ...specimen, specimen_name: omittedIfBlank(specimen.specimen_name),
          fixative_preservation: omittedIfBlank(specimen.fixative_preservation ?? ""),
          collection_date: specimen.collection_date || null,
        })),
      }],
    },
    case_id: draft.caseId,
    diagnosis: reportTextOrNull(draft.sections.diagnosis),
    clinical_information: reportTextOrNull(draft.sections.clinical_information),
    comments: reportTextOrNull(draft.sections.comments),
    reporting_pathologist: draft.pathologist,
    pathologist_title: draft.pathologistTitle,
    report_date: draft.reportDate,
    signature: draft.signature,
    finalized_at: draft.finalizedAt,
    specimen_findings: draft.specimens.map(({ id, sections }) => ({
      specimen_id: id,
      gross_description: reportTextOrNull(sections.gross_description),
      microscopic_description: reportTextOrNull(sections.microscopic_description),
      immunohistochemistry: reportTextOrNull(sections.immunohistochemistry),
      special_stains: reportTextOrNull(sections.special_stains),
      molecular_studies: reportTextOrNull(sections.molecular_studies),
    })),
  };
}

export function exampleDraft(report: ReportSnapshot): Draft {
  const selectedCase = report.patient.cases.find(item => item.id === report.case_id);
  if (!selectedCase) throw new Error("The synthetic example is missing its case.");
  return {
    reportId: report.id, patientId: report.patient.id, identifiers: report.patient.identifiers.map(item => ({ ...item })),
    givenNames: report.patient.given_names, familyName: report.patient.family_name, birthDate: report.patient.birth_date ?? "",
    sex: report.patient.administrative_gender ?? null, pathologist: report.reporting_pathologist,
    caseId: selectedCase.id, accession: selectedCase.accession_number, example: true,
    requestingService: selectedCase.requesting_service ?? "",
    requestingPhysician: selectedCase.requesting_physician ?? "",
    dateReceived: selectedCase.date_received ?? "",
    pathologistTitle: report.pathologist_title, reportDate: report.report_date,
    signature: report.signature, finalizedAt: report.finalized_at,
    templateContributions: [],
    sections: {
      diagnosis: report.diagnosis ?? "",
      clinical_information: report.clinical_information ?? "", comments: report.comments ?? "",
    },
    specimens: selectedCase.specimens.map(specimen => {
      const findings = report.specimen_findings.find(item => item.specimen_id === specimen.id);
      return {
        ...specimen, collection_date: specimen.collection_date ?? "",
        specimen_name: specimen.specimen_name ??
          [specimen.specimen_type, specimen.anatomical_source].filter(Boolean).join(" · "),
        sections: {
          gross_description: findings?.gross_description ?? "",
          microscopic_description: findings?.microscopic_description ?? "",
          immunohistochemistry: findings?.immunohistochemistry ?? "",
          special_stains: findings?.special_stains ?? "",
          molecular_studies: findings?.molecular_studies ?? "",
        },
      };
    }),
  };
}
```

**Source** [`pathodesk/__main__.py`](pathodesk/__main__.py#L1)

```python
"""Print an entirely synthetic report with python -m pathodesk."""

from datetime import date
from uuid import uuid4

from .diagnosis import append_specimen_diagnosis
from .models import Case, PathologyReport, Patient, PatientIdentifier, Specimen, SpecimenFindings
from .reporting import render_report


def build_example_report() -> PathologyReport:
    stomach = Specimen(
        id=uuid4(),
        identifier="A",
        collection_date=date(2026, 1, 15),
        specimen_type="Endoscopic biopsy",
        anatomical_source="Gastric antrum",
        fixative_preservation="10% neutral buffered formalin",
    )
    duodenum = Specimen(
        id=uuid4(),
        identifier="B",
        collection_date=date(2026, 1, 15),
        specimen_type="Endoscopic biopsy",
        anatomical_source="Duodenum",
        fixative_preservation="Formalin (unspecified)",
    )
    case = Case(
        id=uuid4(),
        accession_number="SYN-2026-001", specimens=(stomach, duodenum),
        requesting_physician="Dr. Synthetic Referrer", date_received=date(2026, 1, 16),
    )
    patient = Patient(
        id=uuid4(),
        given_names="Synthetic",
        family_name="Patient One",
        birth_date=date(1980, 5, 12),
        administrative_gender="unknown",
        identifiers=(
            PatientIdentifier(system="https://pathodesk.example/mrn", value="000001"),
        ),
        cases=(case, Case(id=uuid4(), accession_number="SYN-2026-002")),
    )
    return PathologyReport(
        id=uuid4(),
        patient=patient,
        case_id=case.id,
        reporting_pathologist="Dr. Example",
        diagnosis=append_specimen_diagnosis(
            append_specimen_diagnosis("", stomach.model_dump(), "Mild chronic gastritis.", stomach.identifier),
            duodenum.model_dump(), "Duodenal mucosa without significant histologic abnormality.", duodenum.identifier,
        ),
        clinical_information="Intermittent upper abdominal discomfort. Mild antral erythema at endoscopy.",
        specimen_findings=(
            SpecimenFindings(
                specimen_id=stomach.id,
                gross_description="Two tan tissue fragments.",
                microscopic_description="Antral mucosa with mild chronic inflammation.",
            ),
            SpecimenFindings(
                specimen_id=duodenum.id,
                gross_description="Three pale tissue fragments.",
                microscopic_description="Duodenal mucosa with preserved villous architecture.",
            ),
        ),
        comments="Synthetic example for an educational prototype.",
    )


if __name__ == "__main__":
    print(render_report(build_example_report()))
```

## 8. Backend API endpoints

Patient management and working report storage use a single backend process session. Draft structural validation and template rendering retain their stateless contracts. Clinical validation and preview use the current registered patient snapshot when the report ID is known. Unknown standalone synthetic snapshots retain their previous validation behavior.

| Method and route | Request | Response and operation | Validation and errors |
| --- | --- | --- | --- |
| GET `/api/specimen-names` | None | Deduplicated catalog entries with name, type and site | Catalog entries with the same case-insensitive name must agree. |
| GET `/api/templates` | Optional section, catalog name, legacy type and source | Definition summaries, without elements or narrative patterns | Both legacy filter values are required when either is supplied, otherwise 422. Unmatched filters return an empty list. |
| GET `/api/templates/{id}` | Template ID | Complete current definition | Unknown ID returns 404. |
| POST `/api/templates/{id}/validate` | `TemplateRequest` | `{"valid": true}` after checking and rendering the selections | 404 for unknown ID, 409 for stale version, 422 for section, context or value errors. |
| POST `/api/templates/{id}/generate` | `TemplateRequest` | `{"text": "..."}` in the requested or default mode | Same checks and errors as template validation. |
| POST `/api/patients` | RegisterPatient with demographics, request_id and optional confirmed_matches | 201 RegisteredPatient | 409 with potential_duplicates detail and matching summaries, or 422 for invalid fields. |
| GET `/api/patients` | Optional q | PatientSummary list | Searches normalized names, date and identifiers. |
| GET `/api/patients/{id}` | Patient UUID | RegisteredPatient | 404 for unknown patient. |
| PUT `/api/patients/{id}` | UpdatePatient with revision and optional confirmed_matches | Updated RegisteredPatient | 409 for stale revision or unconfirmed matches. |
| GET `/api/patients/{id}/reports` | Patient UUID | ReportSummary list | 404 for unknown patient. |
| POST `/api/reports/drafts` | CreateReport with request_id, patient_id, accession_number and specimen_identifier | 201 StoredReport with draft, timestamps and revision | Reject unknown patient, duplicate accession for the patient and invalid fields. |
| GET `/api/reports/drafts/{id}` | Report UUID | StoredReport with current patient snapshot | 404 for unknown report. |
| PUT `/api/reports/drafts/{id}` | SaveReport with structurally validated draft and current revision | Updated StoredReport | 409 for stale revision, wrong patient/case or conflicting identities. |
| POST `/api/reports/example` | None | 201 StoredReport linking a new synthetic patient and example case | Session-only fixture workflow. |
| POST `/api/reports/drafts/validate` | `ReportDraft` | Canonical structural draft including model defaults | 422 for invalid identities, ownership, range, type or structure. Incomplete clinical data is allowed. |
| GET `/api/reports/example` | None | Fresh synthetic `PathologyReport` with catalog projection | The synthetic fixture independently passes the clinical model. |
| POST `/api/reports/validate` | `PathologyReport` | `{"valid": true, "report": {...}}` with the canonical clinical report | 422 for invalid clinical data. |
| POST `/api/reports/preview` | `PathologyReport` | `{"text": "..."}` from the Python renderer | Same clinical input checks and 422 handling. |

FastAPI additionally serves its generated OpenAPI and documentation routes. Pydantic-backed request models reject extra fields unless the explicit legacy report conversion handles them.

**Source** [`pathodesk/api.py`](pathodesk/api.py#L1)

```python
"""Stateless HTTP access to PathoDesk's existing report and template logic."""

import re
from decimal import Decimal
from typing import Literal
from uuid import UUID

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.responses import JSONResponse
from pydantic import Field

from .__main__ import build_example_report
from .drafts import RecordedLabel, ReportDraft
from .models import Label, PathologyReport, RecordModel
from .patients import (
    CreateReport, PatientMatches, PatientSession, PatientSummary, RegisterPatient, RegisteredPatient,
    ReportSummary, SaveReport, SessionConflict, SessionMissing, StoredReport, UpdatePatient,
)
from .reporting import render_report
from .templates import OutputMode, SpecimenName, Template, TemplateSection, generate_text, load_templates

DECIMAL_INPUT = re.compile(r"[+-]?(?:[0-9]{1,32}(?:\.[0-9]{0,32})?|\.[0-9]{1,32})")


app = FastAPI(title="PathoDesk local API")
library = load_templates()
session = PatientSession()


@app.exception_handler(SessionMissing)
def missing_record(_: Request, error: SessionMissing) -> JSONResponse:
    return JSONResponse(status_code=404, content={"detail": error.args[0]})


@app.exception_handler(SessionConflict)
def record_conflict(_: Request, error: SessionConflict) -> JSONResponse:
    detail = str(error)
    if isinstance(error, PatientMatches):
        detail = {"code": "potential_duplicates", "matches": [item.model_dump(mode="json") for item in error.matches]}
    return JSONResponse(status_code=409, content={"detail": detail})


def specimen_catalog(templates: dict[str, Template]) -> list[SpecimenName]:
    names: dict[str, SpecimenName] = {}
    for template in templates.values():
        for entry in template.applicability.specimen_names:
            key = entry.name.casefold()
            if names.setdefault(key, entry) != entry:
                raise ValueError(f"inconsistent specimen catalog entry: {entry.name}")
    return [names[key] for key in sorted(names)]


@app.get("/api/specimen-names")
def list_specimen_names() -> list[SpecimenName]:
    return specimen_catalog(library)


class TemplateRequest(RecordModel):
    template_version: RecordedLabel
    template_specimen_name: Label | None = None
    section: TemplateSection
    specimen_type: Label | None = None
    anatomical_source: Label | None = None
    mode: OutputMode | None = None
    selections: dict[str, object] = Field(default_factory=dict)


def _template(template_id: str) -> Template:
    if template_id not in library:
        raise HTTPException(404, "Template was not found.")
    return library[template_id]


def _decimal(value: object) -> object:
    if isinstance(value, str):
        if not DECIMAL_INPUT.fullmatch(value):
            raise ValueError("enter a plain decimal number with up to 32 digits on each side")
        return Decimal(value)
    return value


def _generated_text(template_id: str, request: TemplateRequest) -> str:
    template = _template(template_id)
    if request.template_version != template.version:
        raise HTTPException(409, "The requested template version is unavailable. Reopen the template to check its version.")
    if request.section != template.section:
        raise HTTPException(422, "This template does not apply to the requested report section.")
    if (request.specimen_type is None) != (request.anatomical_source is None):
        raise HTTPException(422, "Provide both specimen type and anatomical source for legacy applicability.")
    if request.template_specimen_name is not None:
        entry = next((entry for entry in template.applicability.specimen_names
                      if entry.name == request.template_specimen_name), None)
        applies = entry is not None
        if entry is not None and request.specimen_type is not None and (
            (entry.specimen_type, entry.anatomical_source) != (request.specimen_type, request.anatomical_source)
        ):
            raise HTTPException(422, "Legacy specimen metadata does not match the confirmed specimen name.")
    else:
        applies = request.specimen_type and request.anatomical_source and template.applies_to(
            request.specimen_type, request.anatomical_source
        )
    if not applies:
        raise HTTPException(422, "This template does not apply to the selected specimen.")
    values = dict(request.selections)
    for element in template.elements:
        if element.id not in values:
            continue
        value = values[element.id]
        try:
            if element.kind == "decimal":
                values[element.id] = _decimal(value)
            elif element.kind == "range" and isinstance(value, list):
                values[element.id] = [_decimal(part) for part in value]
        except ValueError as exc:
            raise HTTPException(422, f"{element.label}: {exc}") from exc
    try:
        return generate_text(template, values, mode=request.mode)
    except ValueError as exc:
        message = str(exc)
        field, separator, detail = message.partition(": ")
        label = next((element.label for element in template.elements if element.id == field), None)
        raise HTTPException(422, f"{label}: {detail}" if label and separator else message) from exc


@app.get("/api/templates")
def list_templates(
    section: str | None = None,
    template_specimen_name: str | None = Query(default=None, min_length=1),
    specimen_type: str | None = Query(default=None, min_length=1),
    anatomical_source: str | None = Query(default=None, min_length=1),
) -> list[dict]:
    if (specimen_type is None) != (anatomical_source is None):
        raise HTTPException(422, "Provide both specimen type and anatomical source to filter templates.")
    return [
        template.model_dump(mode="json", exclude={"elements", "narrative"})
        for template in library.values()
        if (section is None or template.section == section)
        and (template.applies_to_name(template_specimen_name) if template_specimen_name is not None else
             specimen_type is None or template.applies_to(specimen_type, anatomical_source))
    ]


@app.get("/api/templates/{template_id}")
def template_definition(template_id: str) -> Template:
    return _template(template_id)


@app.post("/api/templates/{template_id}/validate")
def validate_template(template_id: str, request: TemplateRequest) -> dict[str, bool]:
    _generated_text(template_id, request)
    return {"valid": True}


@app.post("/api/templates/{template_id}/generate")
def generate_template(template_id: str, request: TemplateRequest) -> dict[str, str]:
    return {"text": _generated_text(template_id, request)}


@app.post("/api/reports/drafts", status_code=201)
def create_draft(request: CreateReport) -> StoredReport:
    return session.create_report(request)


@app.post("/api/patients", status_code=201)
def register_patient(request: RegisterPatient) -> RegisteredPatient:
    return session.register(request)


@app.get("/api/patients")
def search_patients(q: str = "") -> list[PatientSummary]:
    return session.search(q)


@app.get("/api/patients/{patient_id}")
def get_patient(patient_id: UUID) -> RegisteredPatient:
    return session.patient(patient_id)


@app.put("/api/patients/{patient_id}")
def update_patient(patient_id: UUID, request: UpdatePatient) -> RegisteredPatient:
    return session.update_patient(patient_id, request)


@app.get("/api/patients/{patient_id}/reports")
def patient_reports(patient_id: UUID) -> list[ReportSummary]:
    return session.reports(patient_id)


@app.get("/api/reports/drafts/{report_id}")
def get_draft(report_id: UUID) -> StoredReport:
    return session.report(report_id)


@app.put("/api/reports/drafts/{report_id}")
def save_draft(report_id: UUID, request: SaveReport) -> StoredReport:
    return session.save_report(report_id, request)


@app.post("/api/reports/drafts/validate")
def validate_draft(draft: ReportDraft) -> ReportDraft:
    return draft


@app.get("/api/reports/example")
def example_report() -> PathologyReport:
    data = build_example_report().model_dump()
    catalog = {(entry.specimen_type, entry.anatomical_source): entry.name
               for entry in specimen_catalog(library) if entry.specimen_type and entry.anatomical_source}
    for case in data["patient"]["cases"]:
        for specimen in case["specimens"]:
            name = catalog.get((specimen["specimen_type"], specimen["anatomical_source"]))
            if name:
                specimen.update(specimen_name=name, template_specimen_name=name)
    return PathologyReport.model_validate(data)


@app.post("/api/reports/example", status_code=201)
def open_example() -> StoredReport:
    report = example_report()
    patient = report.patient.model_dump(exclude={"cases"})
    case = report.case.model_dump(exclude={"specimens"})
    findings = {item.specimen_id: item for item in report.specimen_findings}
    specimens = []
    for specimen in report.case.specimens:
        sections = findings[specimen.id].model_dump(exclude={"specimen_id"}) if specimen.id in findings else {}
        specimens.append({**specimen.model_dump(), "specimen_name": specimen.specimen_name or "",
                          "sections": {key: value or "" for key, value in sections.items()}})
    draft = ReportDraft.model_validate({
        "id": report.id, "patient": patient, "case": {**case, "specimens": specimens},
        "reporting_pathologist": report.reporting_pathologist, "is_example": True,
        "sections": {"diagnosis": report.diagnosis or "", "clinical_information": report.clinical_information or "",
                     "comments": report.comments or ""},
    })
    return session.example(draft)


class ValidatedReport(RecordModel):
    valid: Literal[True] = True
    report: PathologyReport


def canonical_report(report: PathologyReport) -> PathologyReport:
    try:
        draft = session.report(report.id).draft
    except SessionMissing:
        # Standalone validation and rendering of legacy synthetic snapshots.
        return report
    if (report.patient.id, report.case_id) != (draft.patient.id, draft.case.id):
        raise SessionConflict("A report cannot be reassigned to another patient or case.")
    patient = {**draft.patient.model_dump(), "cases": [report.case.model_dump()]}
    return PathologyReport.model_validate({**report.model_dump(), "patient": patient})


@app.post("/api/reports/validate")
def validate_report(report: PathologyReport) -> ValidatedReport:
    return ValidatedReport(report=canonical_report(report))


@app.post("/api/reports/preview")
def preview_report(report: PathologyReport) -> dict[str, str]:
    return {"text": render_report(canonical_report(report))}
```

## 9. Template architecture

A definition has a stable ID, author-maintained exact version, section, source and review metadata, applicability entries, element schema and a deterministic narrative program. The engine validates active inputs, applies conditional rules, then produces narrative prose or ordered label/value lines. It works on an already resolved Python template object independently of HTTP. The dialog pins the loaded version on requests. A changed or unavailable definition leaves saved form values readable and prevents regeneration. The same-version content change remains an authoring limitation.

A confirmed contribution receives its UUID during successful commit. A later update preserves the UUID, version, owner and historical applicability context. One confirmed contribution is allowed per template ID, section and original specimen UUID within a report. A reusable definition offered under a new catalog name for the same specimen can therefore be blocked by an incompatible historical contribution in that slot. Retirement and replacement remain a future workflow.

**Source** [`pathodesk/templates.py`](pathodesk/templates.py#L1)

```python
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
```

**Source** [`frontend/src/TemplateDialog.tsx`](frontend/src/TemplateDialog.tsx#L1)

```tsx
import { useEffect, useRef, useState } from "react";
import { api, errorMessage } from "./api";
import {
  matchesTemplateContext, sectionNames, type ChoiceInput, type Section, type Specimen, type SpecimenName, type TemplateCommit,
  type TemplateContribution, type TemplateForm, type TemplateInput, type TemplateMode,
} from "./report";
import type { TextRange } from "./templateText";
import { ErrorText, Field, Icon, Modal } from "./ui";

type Selection = string | number | { other: string } | (string | { other: string })[];

export type TemplateSummary = {
  id: string;
  label: string;
  section: Section;
  version: string;
  clinical_review_status: string;
  default_mode: TemplateMode;
  applicability: { specimen_types: string[]; anatomical_sources: string[]; specimen_names: SpecimenName[] };
};
type Element = {
  id: string;
  label: string;
  kind: "integer" | "decimal" | "range" | "text" | "date" | "single_choice" | "multiple_choice";
  category: string | null;
  group: string | null;
  guidance: string | null;
  required: boolean;
  when: { field: string; equals: string | number } | null;
  choices: string[];
  allow_other: boolean;
  unit: string | null;
  minimum: string | null;
  maximum: string | null;
};
type Template = TemplateSummary & { elements: Element[] };
type TemplateChoice = { key: string; templateId: string; label: string; saved?: TemplateContribution };

function templateChoices(summaries: TemplateSummary[], contributions: TemplateContribution[], specimen?: Specimen): TemplateChoice[] {
  const savedChoices = new Set<string>();
  const choices = summaries.map(summary => {
    const saved = contributions.find(item => item.context.specimenId === specimen?.id && item.templateId === summary.id);
    if (saved) savedChoices.add(saved.id);
    const label = summary.section === "diagnosis"
      ? `${summary.label} (${saved ? "saved for" : "new for"} Specimen ${saved?.context.specimenIdentifier || specimen?.identifier || "(unlabelled)"})`
      : saved && saved.context.catalogName !== specimen?.template_specimen_name
      ? `${summary.label} (saved for ${saved.context.catalogName})` : summary.label;
    return { key: summary.id, templateId: summary.id, label, saved };
  });
  for (const saved of contributions) {
    if (savedChoices.has(saved.id)) continue;
    const label = summaries.find(item => item.id === saved.templateId)?.label ?? saved.templateId;
    choices.push({ key: saved.id, templateId: saved.templateId, saved,
      label: `${label} (saved for Specimen ${saved.context.specimenIdentifier || "(unlabelled)"}, ${saved.context.catalogName})` });
  }
  return choices;
}

function serialized(element: Element, value: TemplateInput | undefined): Selection | undefined {
  if (value === undefined) return undefined;
  if (typeof value === "string") {
    const text = value.trim();
    if (!text) return undefined;
    if (element.kind !== "integer") return text;
    const integer = Number(text);
    return /^[+-]?\d+$/.test(text) && Number.isSafeInteger(integer) ? integer : text;
  }
  if (Array.isArray(value)) return value.some(item => item.trim()) ? value.map(item => item.trim()) : undefined;
  const choices = [...element.choices, null].filter(choice => value.choices.includes(choice))
    .map(choice => choice ?? { other: value.other.trim() });
  return element.kind === "single_choice" ? choices[0] : choices.length ? choices : undefined;
}

function activeElements(template: Template | null, optional: string[], input: Record<string, TemplateInput>) {
  const values: Record<string, Selection> = {};
  const active = [];
  for (const element of template?.elements ?? []) {
    if (element.when && values[element.when.field] !== element.when.equals) continue;
    const included = element.required || optional.includes(element.id);
    active.push({ element, included });
    const value = included ? serialized(element, input[element.id]) : undefined;
    if (value !== undefined) values[element.id] = value;
  }
  return { active, values };
}

function ElementInput({ element, value, update }: {
  element: Element; value?: TemplateInput; update: (value: TemplateInput) => void;
}) {
  const { label, kind, choices, allow_other, unit } = element;
  const labelWithUnit = unit ? `${label} (${unit})` : label;
  if (kind === "single_choice" || kind === "multiple_choice") {
    const current: ChoiceInput = value && typeof value === "object" && !Array.isArray(value)
      ? value : { choices: [], other: "" };
    const options = allow_other ? [...choices, null] : choices;
    return <>
      {kind === "single_choice"
        ? <Field label={label}>
          <select value={current.choices.length ? options.indexOf(current.choices[0]) : ""} onChange={event => update({
            ...current, choices: event.target.value === "" ? [] : [options[Number(event.target.value)]],
          })}>
            <option value="">Select an option</option>
            {options.map((choice, index) => <option key={index} value={index}>{choice ?? "Other (specify)"}</option>)}
          </select>
        </Field>
        : <fieldset className="choice-group">
          <legend>{label}</legend>
          {options.map((choice, index) => <label key={index}><input type="checkbox"
            checked={current.choices.includes(choice)} onChange={event => update({
              ...current, choices: event.target.checked
                ? [...current.choices, choice] : current.choices.filter(item => item !== choice),
            })} />{choice ?? "Other (specify)"}</label>)}
        </fieldset>}
      {allow_other && current.choices.includes(null) &&
        <Field label={`Specify other ${label.toLowerCase()}`}><input value={current.other}
          onChange={event => update({ ...current, other: event.target.value })} /></Field>}
    </>;
  }

  if (kind === "range") {
    const endpoints = Array.isArray(value) ? value : ["", ""];
    return <fieldset className="range-fields"><legend>{labelWithUnit}</legend>
      {["Lower end", "Upper end"].map((end, index) => <Field label={`${label} ${end.toLowerCase()}`} key={end}>
        <input inputMode="decimal" value={endpoints[index]} onChange={event =>
          update(endpoints.map((part, position) => position === index ? event.target.value : part))} />
      </Field>)}
    </fieldset>;
  }

  return <Field label={labelWithUnit}>{kind === "text"
    ? <textarea rows={2} value={typeof value === "string" ? value : ""} onChange={event => update(event.target.value)} />
    : <input type={kind === "date" ? "date" : "text"} inputMode={kind === "integer" ? "numeric" : kind === "decimal" ? "decimal" : undefined} value={typeof value === "string" ? value : ""}
      onChange={event => update(event.target.value)} />}</Field>;
}

export function TemplateDialog({ specimen, specimens, section, current, contributions, onClose, onCommit }: {
  specimen?: Specimen; specimens: Specimen[]; section: Section; current: string; contributions: TemplateContribution[];
  onClose: () => void; onCommit: (commit: TemplateCommit) => void;
}) {
  const [choices, setChoices] = useState<TemplateChoice[] | null>(null);
  const [choice, setChoice] = useState<TemplateChoice | null>(null);
  const [template, setTemplate] = useState<Template | null>(null);
  const [loadError, setLoadError] = useState("");
  const [optional, setOptional] = useState<string[]>([]);
  const [inputs, setInputs] = useState<Record<string, TemplateInput>>({});
  const [mode, setMode] = useState<TemplateMode>("narrative");
  const [manualText, setManualText] = useState<string | null>(null);
  const [manualBasis, setManualBasis] = useState<string | null>(null);
  const [pendingInsert, setPendingInsert] = useState<{ kind: "insert" | "review"; form: TemplateForm; text: string } | null>(null);
  const [range, setRange] = useState<TextRange | null>(null);
  const [commitError, setCommitError] = useState("");
  const [result, setResult] = useState<{ key: string; text?: string; error?: string } | null>(null);
  const cancelInsertion = useRef<HTMLButtonElement>(null);
  const insertButton = useRef<HTMLButtonElement>(null);
  const hadPendingInsert = useRef(false);
  const confirmedName = specimen?.template_specimen_name;
  const saved = choice?.saved;
  const context = saved?.context ?? (specimen && confirmedName ? {
    specimenId: specimen.id, specimenIdentifier: specimen.identifier, catalogName: confirmedName,
    specimenType: specimen.specimen_type, anatomicalSource: specimen.anatomical_source,
  } : null);
  const otherContent = contributions.some(item => item !== saved && item.location.kind !== "deleted");
  const incompatible = saved?.owner.scope === "specimen" && !matchesTemplateContext(specimen, saved.context);
  const originalSpecimen = saved && specimens.find(item => item.id === saved.context.specimenId);
  const sharedContextChanged = saved?.owner.scope === "report" && !matchesTemplateContext(originalSpecimen, saved.context);

  function activate(next: TemplateChoice | null) {
    if (next === choice) return;
    setChoice(next);
    setTemplate(null);
    setResult(null);
    setLoadError("");
    setCommitError("");
  }

  useEffect(() => {
    if (pendingInsert !== null) cancelInsertion.current?.focus();
    else if (hadPendingInsert.current) insertButton.current?.focus();
    hadPendingInsert.current = pendingInsert !== null;
  }, [pendingInsert]);

  useEffect(() => {
    const controller = new AbortController();
    function show(items: TemplateSummary[]) {
      if (controller.signal.aborted) return;
      const options = templateChoices(items, contributions, specimen);
      setChoices(options);
      const currentSaved = [...contributions].reverse().filter(item => item.context.specimenId === specimen?.id);
      const recent = currentSaved.find(item => items.some(summary => summary.id === item.templateId)) ?? currentSaved[0];
      activate((recent && options.find(item => item.saved?.id === recent.id)) ?? options[0] ?? null);
    }
    if (!confirmedName) show([]);
    else {
      const query = new URLSearchParams({ section, template_specimen_name: confirmedName });
      api<TemplateSummary[]>(`/templates?${query}`, { signal: controller.signal }).then(show).catch(error => {
        if (controller.signal.aborted) return;
        show([]);
        setLoadError(errorMessage(error));
      });
    }
    return () => controller.abort();
  }, [section, confirmedName]);

  useEffect(() => {
    if (!choice) return;
    const controller = new AbortController();
    const original = choice.saved;
    const unavailable = original && `The original template version (${original.templateVersion}) is unavailable. Its original applicability cannot be verified. The saved form and report text are preserved.`;
    api<Template>(`/templates/${choice.templateId}`, { signal: controller.signal }).then(definition => {
      if (controller.signal.aborted) return;
      if (definition.id !== choice.templateId) {
        setLoadError(unavailable || "The selected template is unavailable.");
        return;
      }
      if (original && original.templateVersion !== definition.version) {
        setLoadError(`The original template version (${original.templateVersion}) differs from the installed version (${definition.version}). Applicability to the original context is unverified. The saved form and report text are preserved.`);
        return;
      }
      if (original && (definition.section !== section || !definition.applicability.specimen_names.some(entry =>
        entry.name === original.context.catalogName && entry.specimen_type === original.context.specimenType &&
        entry.anatomical_source === original.context.anatomicalSource))) {
        setLoadError("The original specimen applicability could not be verified against this template definition.");
        return;
      }
      setOptional(original?.optional ?? []);
      setInputs(original?.inputs ?? {});
      setMode(original?.mode ?? definition.default_mode);
      setManualText(original && original.insertedText !== original.generatedText ? original.insertedText : null);
      setManualBasis(original ? "restoring" : null);
      setTemplate(definition);
    }).catch(error => { if (!controller.signal.aborted) setLoadError(unavailable || errorMessage(error)); });
    return () => controller.abort();
  }, [choice]);

  const readyTemplate = incompatible ? null : template;
  const { active, values } = activeElements(readyTemplate, optional, inputs);
  const payload = JSON.stringify({ template_specimen_name: context?.catalogName, template_version: readyTemplate?.version,
    section, selections: values, mode });
  const requestId = context ? readyTemplate?.id : null;
  const requestKey = `${choice?.key}:${payload}`;
  useEffect(() => {
    if (!requestId) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      api<{ text: string }>(`/templates/${requestId}/generate`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: payload, signal: controller.signal,
      }).then(data => {
        if (!controller.signal.aborted) setResult({ key: requestKey, text: data.text });
      }).catch(error => {
        if (!controller.signal.aborted) setResult({ key: requestKey, error: errorMessage(error) });
      });
    }, 220);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [payload, requestId, requestKey]);

  const currentResult = result?.key === requestKey ? result : null;
  const preview = manualText ?? currentResult?.text ?? "";
  const staleManual = manualText !== null && manualBasis !== requestKey && manualBasis !== "restoring";
  useEffect(() => {
    if (readyTemplate && manualBasis === "restoring") setManualBasis(requestKey);
  }, [readyTemplate, manualBasis, requestKey]);

  function apply(form: TemplateForm, placement: TemplateCommit["placement"], expectedText = current) {
    if (!context) return;
    try {
      onCommit({ form, placement, expectedText, context, contributionId: saved?.id });
    } catch (error) {
      setCommitError(errorMessage(error));
    }
  }

  function confirm() {
    if (!readyTemplate || currentResult?.text === undefined || staleManual) return;
    const form: TemplateForm = {
      templateId: readyTemplate.id, templateVersion: readyTemplate.version,
      mode, generatedText: currentResult.text, insertedText: preview.trim(),
      optional, inputs,
    };
    setCommitError("");
    if (saved?.location.kind === "intact") {
      apply(form, "update");
    } else if (saved) {
      setRange(null);
      setPendingInsert({ kind: "review", form, text: current });
    } else if (current.trim()) {
      setPendingInsert({ kind: "insert", form, text: current });
    } else {
      apply(form, current ? "append" : "replace");
    }
  }
  const availableGroups = active.reduce<Record<string, typeof active>>((groups, item) => {
    const heading = [item.element.category, item.element.group].filter(Boolean).join(" / ") || "Reporting elements";
    (groups[heading] ??= []).push(item);
    return groups;
  }, Object.create(null));

  const subtitle = specimen
    ? [specimen.specimen_name.trim(), `Specimen ${specimen.identifier || "(unlabelled)"}`].filter(Boolean).join(", ")
    : undefined;
  return <Modal title={`${sectionNames[section]} template`}
    subtitle={subtitle} close={onClose} size="template-modal">
    <div className="modal-scroll template-content" inert={pendingInsert !== null} hidden={pendingInsert?.kind === "review"}>
      <ErrorText message={loadError} />
      {incompatible && <ErrorText message="This saved template was completed for a different specimen context. Review the retained findings in the report editor. Regeneration and template updates are unavailable." />}
      {!confirmedName && specimen && <p className="empty-note">No template is associated with this specimen name. You can write the section manually or select a name from the specimen suggestions.</p>}
      {confirmedName && choices === null && !loadError && <p role="status">Loading applicable templates…</p>}
      {confirmedName && choices?.length === 0 && !loadError && <p className="empty-note">No templates match this specimen and report section. You can write the section manually.</p>}
      {!!choices?.length && <>
          <div className="template-columns">
            <aside className="template-elements">
              <Field label="Applicable template"><select value={choice?.key ?? ""} onChange={event => {
                const selected = choices.find(item => item.key === event.target.value);
                if (selected) activate(selected);
              }}>
                {choices.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}
              </select></Field>
              {readyTemplate && <p className="selected-template-name" aria-hidden="true">{readyTemplate.label}</p>}
              {readyTemplate && <p className="fine-print">{readyTemplate.clinical_review_status}</p>}
              {saved &&
                <p className="fine-print">Original template context: Specimen {saved.context.specimenIdentifier || "(unlabelled)"}, {saved.context.catalogName}.</p>}
              {sharedContextChanged && <p className="fine-print">
                {originalSpecimen ? "The original specimen context has changed." : "The original specimen was removed."}
                {" Review the retained shared text in its original context."}
              </p>}
              {saved && (incompatible || loadError) && <details>
                <summary>View saved template response</summary>
                <Field label="Saved form values"><textarea readOnly rows={5}
                  value={JSON.stringify({ optional: saved.optional, inputs: saved.inputs, mode: saved.mode }, null, 2)} /></Field>
                <Field label="Previously inserted text"><textarea readOnly rows={3} value={saved.insertedText} /></Field>
              </details>}
              <h3>Available elements</h3>
              <div className="available-elements-list">
                {Object.entries(availableGroups).map(([group, items]) => <section key={group} className="element-group">
                  <h4>{group}</h4>
                  {items.map(({ element, included }) => (
                    <div key={element.id} className={`element-option ${included ? "included" : ""}`}>
                      <span>{element.label}{element.required && <small>Required</small>}</span>
                      {element.required ? <Icon name="check" size={16} /> : <button type="button" className="icon-button"
                        aria-label={`${included ? "Remove" : "Add"} ${element.label}`}
                        title={`${included ? "Remove" : "Add"} ${element.label}`}
                        onClick={() => {
                          setOptional(previous => included ? previous.filter(id => id !== element.id) : [...previous, element.id]);
                          if (included) setInputs(previous => {
                            const next = { ...previous }; delete next[element.id]; return next;
                          });
                        }}><Icon name={included ? "minus" : "plus"} size={16} /></button>}
                    </div>
                  ))}
                </section>)}
              </div>
            </aside>
            <section className="selected-elements" aria-label="Selected reporting elements">
              <h3>Selected elements</h3>
              {readyTemplate && active.every(item => !item.included) &&
                <p className="muted">Add an optional element to enter a finding.</p>}
              {active.filter(item => item.included).map(({ element }) => <div className="selected-field" key={element.id}>
                {element.guidance && <p className="fine-print">{element.guidance}</p>}
                <ElementInput element={element} value={inputs[element.id]}
                  update={value => setInputs(previous => ({ ...previous, [element.id]: value }))} />
              </div>)}
            </section>
          </div>
          {readyTemplate && <section className="template-preview">
            <div className="preview-heading">
              <h3>Generated text</h3>
              <Field label="Output format"><select value={mode} onChange={event => setMode(event.target.value as TemplateMode)}>
                <option value="narrative">Narrative</option><option value="synoptic">Synoptic</option>
              </select></Field>
            </div>
            <ErrorText message={currentResult?.error ?? ""} />
            <Field label="Editable generated text"><textarea rows={4} value={preview}
              placeholder="Generated text appears here as you enter values."
              onChange={event => { setManualText(event.target.value); setManualBasis(requestKey); }} /></Field>
            {staleManual && <button type="button" className="button secondary"
              onClick={() => setManualBasis(requestKey)}>Keep edited preview</button>}
            {saved && saved.location.kind !== "intact" && <p className="fine-print">
              {saved.location.kind === "deleted" ? "The previous contribution was removed." : "The previous contribution could not be located reliably."}
              {" Choose where to apply the updated text."}
            </p>}
            <p className="fine-print" role="status">
              {manualText !== null ? "Manual edits are protected. Regenerate text to replace them with the current selections."
                : currentResult === null ? "Updating preview…" : "Review generated text before inserting it."}
            </p>
          </section>}
        </>}
    </div>
    {pendingInsert?.kind === "review" && <div className="modal-scroll template-content">
      <p>Select the exact text to replace, or place the cursor where you want to insert the update. Review the current text for any previous findings.</p>
      <Field label="Current report text"><textarea rows={5} readOnly value={pendingInsert.text}
        onSelect={event => setRange({ start: event.currentTarget.selectionStart, end: event.currentTarget.selectionEnd })}
        onClick={event => setRange({ start: event.currentTarget.selectionStart, end: event.currentTarget.selectionEnd })} /></Field>
      <Field label="Proposed template text"><textarea rows={4} readOnly value={pendingInsert.form.insertedText} /></Field>
    </div>}
    <ErrorText message={commitError} />
    <footer className="modal-footer">
      {pendingInsert
        ? <>
          {pendingInsert.kind === "insert" && <span className="footer-message">This section already contains text.</span>}
          <button type="button" ref={cancelInsertion} className="button secondary"
            onClick={() => { setPendingInsert(null); setCommitError(""); }}>
            {pendingInsert.kind === "insert" ? "Cancel insertion" : "Cancel update"}
          </button>
          {pendingInsert.kind === "insert" ? <>
            <button type="button" className="button secondary" disabled={otherContent}
              onClick={() => apply(pendingInsert.form, "replace", pendingInsert.text)}>Replace</button>
            <button type="button" className="button primary"
              onClick={() => apply(pendingInsert.form, "append", pendingInsert.text)}>Append</button>
          </> : <button type="button" className="button primary"
            disabled={!range || (range.start === range.end && !pendingInsert.form.insertedText)}
            onClick={() => { if (range) apply(pendingInsert.form, range, pendingInsert.text); }}>
            {range && range.start === range.end ? "Insert at cursor" : "Apply to selection"}
          </button>}
        </>
        : <><button type="button" className="button secondary" onClick={onClose}>Cancel</button>
          <button type="button" className="button secondary" disabled={manualText === null || currentResult?.text === undefined}
            onClick={() => setManualText(null)}>Regenerate text</button>
          <button type="button" ref={insertButton} className="button primary"
            disabled={!readyTemplate || currentResult?.text === undefined || staleManual || (!saved && !preview.trim())}
            onClick={confirm}>{saved ? "Update template" : "Insert into report"}</button></>}
    </footer>
  </Modal>;
}
```

## 10. Specimen and contribution operations

The specimen UUID stays stable across metadata corrections and confirmed relabelling. The UI defers clinical identity changes to selection, Enter or blur, keeps findings for review when confirmed, and restores the previous association on cancel. Applicability, definition version and range integrity are independent. Reset clears only the selected specimen's findings, optional expansion, review state and owned contributions. Removal preserves remaining order and UUIDs. Shared forms survive either operation, even when their historical specimen is removed. Undo restores one prior draft snapshot until the next draft edit. Optional section removal clears its own text and forms only.

Report or specimen text and the confirmed form commit together. Non-empty automated replacements cannot intersect another intact contribution. Cursor insertion at either edge is valid, and insertion strictly inside another intact contribution is blocked. Manual edits conservatively update the location or mark it changed or deleted. Offsets count JavaScript UTF-16 code units.

**Source** [`frontend/src/report.ts`](frontend/src/report.ts#L296)

```typescript
export function sectionText(draft: Draft, specimenId: string, section: Section): string {
  if (section in reportSections) return draft.sections[section as ReportSection];
  return draft.specimens.find(item => item.id === specimenId)?.sections[section as SpecimenSection] ?? "";
}

function writeSection(draft: Draft, specimenId: string, section: Section, value: string): Draft {
  if (section in reportSections) return {
    ...draft, sections: { ...draft.sections, [section]: value },
    ...(section === "diagnosis" && reportTextOrNull(value) === null ? { diagnosisReviewRequired: false } : {}),
  };
  return {
    ...draft, specimens: draft.specimens.map(item => item.id === specimenId
      ? { ...item, sections: { ...item.sections, [section]: value } } : item),
  };
}
import { intersects, trackContribution, type ContributionLocation, type TextRange } from "./templateText";


export function sectionContributions(draft: Draft, specimenId: string, section: Section): TemplateContribution[] {
  return draft.templateContributions.filter(item =>
    item.reportId === draft.reportId && item.section === section
    && (item.owner.scope === "report" || item.owner.specimenId === specimenId));
}

export function updateSection(draft: Draft, specimenId: string, section: Section, value: string): Draft {
  const before = sectionText(draft, specimenId, section);
  if (before === value) return draft;
  const contributions = new Set(sectionContributions(draft, specimenId, section));
  return {
    ...writeSection(draft, specimenId, section, value),
    templateContributions: draft.templateContributions.map(item => contributions.has(item)
      ? { ...item, location: trackContribution(before, value, item.location, item.insertedText) }
      : item),
  };
}

export function commitTemplate(draft: Draft, specimenId: string, section: Section, commit: TemplateCommit): Draft {
  const before = sectionText(draft, specimenId, section);
  if (before !== commit.expectedText || section === "special_stains" || section === "molecular_studies") {
    throw new Error("The report changed. Reopen this template before applying the update.");
  }
  const { form, placement, context, contributionId } = commit;
  const sectionForms = sectionContributions(draft, specimenId, section);
  const previous = sectionForms.find(item => item.id === contributionId);
  const specimen = draft.specimens.find(item => item.id === specimenId);
  if (contributionId) {
    if (!previous || previous.templateId !== form.templateId || previous.templateVersion !== form.templateVersion) {
      throw new Error("The confirmed template or its version has changed. Reopen the template.");
    }
    if (previous.owner.scope === "specimen" && !matchesTemplateContext(specimen, previous.context)) {
      throw new Error("The saved template belongs to a different specimen context. Review the report text manually.");
    }
  } else {
    if (!matchesTemplateContext(specimen, context)) {
      throw new Error("The specimen context changed. Reopen the template before inserting.");
    }
    if (sectionForms.some(item => item.context.specimenId === specimenId && item.templateId === form.templateId)) {
      throw new Error("Update the saved contribution instead of inserting a duplicate.");
    }
  }
  const otherForms = new Set(sectionForms.filter(item => item !== previous));
  let range: TextRange;
  let prefix = "";
  if (placement === "update") {
    if (previous?.location.kind !== "intact" ||
        before.slice(previous.location.start, previous.location.end) !== previous.insertedText) {
      throw new Error("The previous contribution cannot be located reliably. Select where to apply the update.");
    }
    range = previous.location;
  } else if (placement === "replace") {
    if (previous || [...otherForms].some(item => item.location.kind !== "deleted")) {
      throw new Error("Replacing the whole section would affect existing template content.");
    }
    range = { start: 0, end: before.length };
  } else if (placement === "append") {
    if (previous) throw new Error("Update the saved contribution instead of appending a duplicate.");
    range = { start: before.length, end: before.length };
    prefix = before && form.insertedText ? (before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n") : "";
  } else {
    if (!previous || !Number.isInteger(placement.start) || !Number.isInteger(placement.end) ||
        placement.start < 0 || placement.end < placement.start || placement.end > before.length) {
      throw new Error("Select the text to replace or place the cursor where the updated text should go.");
    }
    range = placement;
  }
  for (const item of otherForms) {
    if (item.location.kind === "intact" && intersects(range, item.location)) {
      throw new Error("Your selection overlaps another template contribution. Select a different range.");
    }
  }
  const insert = prefix + form.insertedText;
  const after = before.slice(0, range.start) + insert + before.slice(range.end);
  const shift = insert.length - (range.end - range.start);
  const templateContributions = draft.templateContributions.filter(item => item !== previous).map(item => {
    if (!otherForms.has(item) || item.location.kind !== "intact" || item.location.start < range.end) return item;
    return { ...item, location: { kind: "intact" as const, start: item.location.start + shift,
      end: item.location.end + shift } };
  });
  const owner: TemplateOwner = section in reportSections ? { scope: "report" } : { scope: "specimen", specimenId };
  templateContributions.push({ ...form, id: previous?.id ?? crypto.randomUUID(), reportId: draft.reportId,
    owner: previous?.owner ?? owner, context: previous?.context ?? context, section, location: form.insertedText
    ? { kind: "intact", start: range.start + prefix.length, end: range.start + insert.length }
    : { kind: "deleted" } });
  return { ...writeSection(draft, specimenId, section, after), templateContributions };
}
```

**Source** [`frontend/src/templateText.ts`](frontend/src/templateText.ts#L1)

```typescript
export type TextRange = { start: number; end: number };
export type ContributionLocation =
  | { kind: "intact"; start: number; end: number }
  | { kind: "changed" | "deleted" };

export function trackContribution(
  before: string, after: string, location: ContributionLocation, insertedText: string,
): ContributionLocation {
  if (before === after) return location;
  if (!after && insertedText) return { kind: "deleted" };
  if (location.kind !== "intact") return location;
  if (before.slice(location.start, location.end) !== insertedText) return { kind: "changed" };

  const limit = Math.min(before.length, after.length);
  let prefix = 0;
  let suffix = 0;
  while (prefix < limit && before[prefix] === after[prefix]) prefix++;
  while (suffix < limit && before[before.length - 1 - suffix] === after[after.length - 1 - suffix]) suffix++;
  // Repeated text can make more than one minimal single edit possible.
  const kept = Math.min(limit, prefix + suffix);
  const earliest = Math.max(0, kept - suffix);
  const latest = Math.min(kept, prefix);
  const removed = before.length - kept;
  const inserted = after.length - kept;
  if (earliest >= location.end) return location;
  if (latest + removed <= location.start) {
    const shift = inserted - removed;
    const shifted = { kind: "intact" as const, start: location.start + shift, end: location.end + shift };
    if (after.slice(shifted.start, shifted.end) === insertedText) return shifted;
  }
  if (!inserted && latest <= location.start && earliest + removed >= location.end) return { kind: "deleted" };
  return { kind: "changed" };
}

export function intersects(range: TextRange, contribution: TextRange): boolean {
  return range.start < contribution.end && range.end > contribution.start;
}
```

**Source** [`frontend/src/App.tsx`](frontend/src/App.tsx#L1)

```tsx
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { api, errorMessage, post, put } from "./api";
import {
  administrativeSexLabels, blankSpecimen, changeDraftSpecimen, commitTemplate, laboratoryIdentifierSystem, sectionContributions, sectionNames, sectionText,
  hasSpecimenFindings, normalizedSpecimenName, optionalFindings, primaryPatientIdentifier,
  reportTextOrNull, specimenIdentityChanged, updateSection,
  type Draft, type OptionalFinding, type Section, type Specimen, type SpecimenIdentity, type SpecimenName,
} from "./report";
import { TemplateDialog, type TemplateSummary } from "./TemplateDialog";
import { SearchableField, SpecimenNameField } from "./SpecimenNameField";
import { SpecimenList, specimenLabel, type SpecimenAction } from "./SpecimenList";
import { ErrorText, Field, Icon, Modal } from "./ui";
import { Logo } from "./Logo";
import { ReportPreview } from "./ReportPreview";
import { restoreDraft, serializeDraft } from "./draftSerialization";
import { PatientForm, PatientRecordView, PatientSearch, patientName, type PatientRecord, type ReportSummary, type StoredReport } from "./Patients";

type EditorModal = "new" | "register" | "editPatient" | "specimen" | "preview" | "library" | "settings" | null;
const readingSizes = ["compact", "comfortable", "large", "extra-large"] as const;
type ReadingSize = typeof readingSizes[number];
const readingSizeKey = "pathodesk.report-reading-size";
const requestingServices = [
  "Gastroenterology", "General Surgery", "Visceral Surgery", "Internal Medicine", "Dermatology", "Gynecology",
  "Urology", "Oncology", "Hematology", "Pulmonology", "Ear, Nose and Throat", "Other",
];
const preservationOptions = [
  "10% neutral buffered formalin", "Formalin (unspecified)", "Fresh / unfixed", "Alcohol-based fixative",
  "Bouin solution", "Michel transport medium", "Glutaraldehyde", "Saline", "Other",
].map(name => ({ name }));

function isReadingSize(value: string | null): value is ReadingSize {
  return readingSizes.some(size => size === value);
}

function initialReadingSize(): ReadingSize {
  try {
    const saved = window.localStorage.getItem(readingSizeKey);
    if (isReadingSize(saved)) return saved;
  } catch { /* The preference remains available for the current page. */ }
  return "comfortable";
}
type DraftEditor = (edit: (draft: Draft) => Draft) => void;

function NewReport({ close, create, pending, error, patient }: {
  close: () => void; create: (data: object) => void; pending: boolean; error: string; patient: PatientRecord;
}) {
  const requestId = useRef(crypto.randomUUID());
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pending) create({ ...Object.fromEntries(new FormData(event.currentTarget)),
      patient_id: patient.id, request_id: requestId.current });
  }
  return <Modal title="New report" subtitle={patientName(patient)} close={close} size="small-modal">
    <form onSubmit={submit}>
      <div className="modal-scroll form-stack">
        <Field label="Case identifier or accession number"><input autoFocus name="accession_number" autoComplete="off" required /></Field>
        <Field label="Initial specimen identifier"><input name="specimen_identifier" autoComplete="off" required /></Field>
        <ErrorText message={error} />
      </div>
      <footer className="modal-footer">
        <button className="button secondary" type="button" onClick={close}>Cancel</button>
        <button className="button primary" disabled={pending}>{pending ? "Creating…" : "Create"}</button>
      </footer>
    </form>
  </Modal>;
}

function AddSpecimen({ close, add, specimens }: {
  close: () => void; add: (specimen: Specimen) => void; specimens: Specimen[];
}) {
  const [identifier, setIdentifier] = useState("");
  const [error, setError] = useState("");
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const label = identifier.trim();
    if (!label) { setError("Enter a specimen identifier."); return; }
    if (specimens.some(item => item.identifier.trim() === label)) {
      setError("This specimen identifier is already in the case."); return;
    }
    add(blankSpecimen(crypto.randomUUID(), label));
  }
  return <Modal title="Add specimen" close={close} size="small-modal">
    <form onSubmit={submit}>
      <div className="modal-scroll form-stack">
        <Field label="New specimen identifier"><input autoFocus required autoComplete="off"
          value={identifier} onChange={event => { setIdentifier(event.target.value); setError(""); }} /></Field>
        <ErrorText message={error} />
      </div>
      <footer className="modal-footer">
        <button className="button secondary" type="button" onClick={close}>Cancel</button>
        <button className="button primary">Add specimen</button>
      </footer>
    </form>
  </Modal>;
}

function TemplateLibrary({ close }: { close: () => void }) {
  const [templates, setTemplates] = useState<TemplateSummary[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    api<TemplateSummary[]>("/templates", { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setTemplates(data);
    }).catch(error => { if (!controller.signal.aborted) setError(errorMessage(error)); });
    return () => controller.abort();
  }, []);
  return <Modal title="Template library" subtitle="Read-only educational templates" close={close} size="preview-modal">
    <div className="modal-scroll">
      <ErrorText message={error} />
      {!templates && !error && <p role="status">Loading templates…</p>}
      {templates?.map(template => <article className="library-entry" key={template.id}>
        <Icon name="template" /><div><h3>{template.label}</h3>
          <p>{sectionNames[template.section]} · Version {template.version}</p>
          <p>{template.applicability.specimen_types.join(", ")} · {template.clinical_review_status}</p></div>
      </article>)}
    </div>
    <footer className="modal-footer"><button className="button secondary" onClick={close}>Close library</button></footer>
  </Modal>;
}

function Metadata({ draft, selected, select, update, add, catalog, onSpecimenAction, openPatient }: {
  draft: Draft; selected?: Specimen; select: (id: string) => void; update: DraftEditor; add: () => void;
  onSpecimenAction: (id: string, action: SpecimenAction) => void;
  catalog: SpecimenName[];
  openPatient?: () => void;
}) {
  function changeIdentity(identity: SpecimenIdentity) {
    if (!selected) return;
    const needsReview = specimenIdentityChanged(selected, identity) && hasSpecimenFindings(draft, selected);
    if (needsReview && !window.confirm(
      "Changing the specimen name may affect the applicability of its existing findings and templates. Keep the existing findings for review?",
    )) return;
    if (selected.specimen_name === identity.specimen_name && !specimenIdentityChanged(selected, identity)) return;
    updateSpecimen({ ...identity, findingsReviewRequired: needsReview || selected.findingsReviewRequired });
  }

  function updateSpecimen(fields: Partial<Omit<Specimen, "id" | "sections">>) {
    update(previous => {
      const current = previous.specimens.find(item => item.id === selected?.id);
      if (!current) return previous;
      const next = { ...current, ...fields };
      const diagnosisAffected = specimenIdentityChanged(current, next) || current.identifier.trim() !== next.identifier.trim();
      return {
        ...previous,
        diagnosisReviewRequired: previous.diagnosisReviewRequired ||
          (diagnosisAffected && reportTextOrNull(previous.sections.diagnosis) !== null),
        specimens: previous.specimens.map(item => item === current ? next : item),
      };
    });
  }
  return <aside className="metadata" aria-label="Patient and specimen information">
    <section className="panel metadata-panel">
      <header className="panel-heading"><span className="section-icon"><Icon name="user" /></span><h2>Patient information</h2></header>
      <div className="form-stack">
        <Field label="Patient identifier"><input readOnly value={primaryPatientIdentifier(draft)?.value ?? ""} /></Field>
        <Field label="Full patient name"><input readOnly value={[draft.givenNames, draft.familyName].filter(Boolean).join(" ")} /></Field>
        <div className="field-pair">
          <Field label="Date of birth"><input readOnly type="date" value={draft.birthDate} /></Field>
          <Field label="Sex (administrative)"><input readOnly value={draft.sex ? administrativeSexLabels[draft.sex] : ""} /></Field>
        </div>
        {openPatient && <button type="button" className="button secondary" onClick={openPatient}>Open patient record</button>}
      </div>
    </section>
    <section className="panel metadata-panel">
      <header className="panel-heading"><h2>Case information</h2></header>
      <div className="form-stack">
        <Field label="Accession number"><input value={draft.accession}
          onChange={event => update(previous => ({ ...previous, accession: event.target.value }))} /></Field>
        <Field label="Requesting service"><input list="requesting-services" autoComplete="off"
          value={draft.requestingService ?? ""}
          onChange={event => update(previous => ({ ...previous, requestingService: event.target.value }))} /></Field>
        <Field label="Requesting physician"><input value={draft.requestingPhysician ?? ""}
          onChange={event => update(previous => ({ ...previous, requestingPhysician: event.target.value }))} /></Field>
        <Field label="Date received"><input type="date" value={draft.dateReceived ?? ""}
          onChange={event => update(previous => ({ ...previous, dateReceived: event.target.value }))} /></Field>
      </div>
      <datalist id="requesting-services">
        {requestingServices.map(service => <option key={service} value={service} />)}
      </datalist>
    </section>
    <section className="panel metadata-panel">
      <header className="panel-heading split-heading"><div><span className="section-icon"><Icon name="specimen" /></span>
        <h2>Specimens</h2></div><button id="add-specimen" className="button secondary compact" onClick={add}><Icon name="plus" size={14} /> Add specimen</button></header>
      {draft.specimens.length > 0
        ? <SpecimenList specimens={draft.specimens} selectedId={selected?.id} select={select} onAction={onSpecimenAction} />
        : <p className="empty-note">No specimens in this draft.</p>}
      {selected && <div className="form-stack">
        <div className="field-pair">
          <Field label="Specimen identifier"><input value={selected.identifier}
            onChange={event => updateSpecimen({ identifier: event.target.value })} /></Field>
          <Field label="Collection date"><input type="date" value={selected.collection_date}
            onChange={event => updateSpecimen({ collection_date: event.target.value })} /></Field>
        </div>
        <SpecimenNameField key={selected.id} value={selected.specimen_name} catalog={catalog}
          onEdit={name => {
            const sameName = normalizedSpecimenName(name) === normalizedSpecimenName(selected.specimen_name);
            changeIdentity({ specimen_name: name, template_specimen_name: sameName ? selected.template_specimen_name : null,
              specimen_type: sameName ? selected.specimen_type : null,
              anatomical_source: sameName ? selected.anatomical_source : null });
          }}
          onSelect={entry => changeIdentity({ specimen_name: entry.name, template_specimen_name: entry.name,
            specimen_type: entry.specimen_type, anatomical_source: entry.anatomical_source })} />
        {selected.findingsReviewRequired && <div>
          <p className="fine-print" role="status">Review retained findings for {specimenLabel(selected)}.</p>
          <button type="button" className="button secondary compact"
            onClick={() => updateSpecimen({ findingsReviewRequired: false })}>Acknowledge review</button>
        </div>}
        <SearchableField key={`preservation-${selected.id}`} label="Fixative / preservation"
          suggestionsLabel="Preservation suggestions" value={selected.fixative_preservation ?? ""} catalog={preservationOptions}
          onEdit={name => updateSpecimen({ fixative_preservation: name })}
          onSelect={entry => updateSpecimen({ fixative_preservation: entry.name })} />
      </div>}
    </section>
  </aside>;
}

function SectionField({ section, value, change, openTemplate, onRemove, placeholder }: {
  section: Section; value: string; change: (value: string) => void; openTemplate?: () => void;
  onRemove?: () => void; placeholder?: string;
}) {
  const id = useId();
  const name = sectionNames[section];
  const Heading = section === "diagnosis" || section === "clinical_information" ? "h3" : "h4";
  return <div className="report-field" data-section={section}>
    <div className="report-field-heading">
      <Heading><label htmlFor={id}>{name}</label></Heading>
      {(openTemplate || onRemove) && <div className="report-field-actions">
        {onRemove && <button className="button report-section-toggle" type="button"
          aria-label={`Remove ${name.toLowerCase()} section`} onClick={onRemove}>Remove</button>}
        {openTemplate && <button className="icon-button template-trigger" type="button"
        title={`Open ${name.toLowerCase()} template`} aria-label={`Open templates for ${name}`} onClick={openTemplate}>
        <Icon name="template" size={17} />
        </button>}
      </div>}
    </div>
    <textarea id={id} rows={section === "diagnosis" ? 3 : 2}
      placeholder={placeholder ?? `Enter ${name.toLowerCase()}…`} value={value}
      onChange={event => change(event.target.value)} />
  </div>;
}

function OptionalFindingField({ specimen, section, update, openTemplate, hasSavedForm }: {
  specimen: Specimen; section: OptionalFinding; update: DraftEditor; openTemplate?: () => void; hasSavedForm: boolean;
}) {
  const { id: specimenId } = specimen;
  const value = specimen.sections[section] ?? "";
  const name = sectionNames[section];
  const expanded = specimen.expandedFindings?.includes(section);

  function setExpanded(draft: Draft, visible: boolean): Draft {
    return { ...draft, specimens: draft.specimens.map(item => {
      if (item.id !== specimenId) return item;
      const active = (item.expandedFindings ?? []).filter(entry => entry !== section);
      return { ...item, expandedFindings: visible ? [...active, section] : active };
    }) };
  }

  function remove() {
    if ((value.trim() || hasSavedForm) &&
      !window.confirm(`Remove this specimen’s ${name} section, its findings and any saved template forms for this section?`)) return;
    update(previous => ({
      ...setExpanded(updateSection(previous, specimenId, section, ""), false),
      templateContributions: previous.templateContributions.filter(item =>
        item.owner.scope !== "specimen" || item.owner.specimenId !== specimenId || item.section !== section),
    }));
  }

  return expanded || value
    ? <SectionField section={section} value={value} openTemplate={openTemplate} onRemove={remove}
      placeholder={section === "immunohistochemistry" ? "Enter immunohistochemical findings..." : `Enter ${name.toLowerCase()} findings...`}
      change={text => update(previous => setExpanded(updateSection(previous, specimenId, section, text), true))} />
    : <button className="button report-section-toggle" type="button" onClick={() => update(previous => setExpanded(previous, true))}>
      <Icon name="plus" size={16} /> Add {name.toLowerCase()}
    </button>;
}

function ReportEditor({ draft, selected, update, onTemplate }: {
  draft: Draft; selected?: Specimen; update: DraftEditor; onTemplate: (section: Section) => void;
}) {
  function field(section: Section, withTemplate = false) {
    const specimenId = selected?.id ?? "";
    return <SectionField key={section} section={section} value={sectionText(draft, specimenId, section)}
      change={value => update(previous => updateSection(previous, specimenId, section, value))}
      openTemplate={withTemplate && (selected || sectionContributions(draft, specimenId, section).length)
        ? () => onTemplate(section) : undefined} />;
  }
  return <section className="panel report-editor" aria-label="Report editor">
    <header className="panel-heading"><span className="section-icon"><Icon name="file" /></span><h2>Report content</h2></header>
    <div className="editor-body">
      <div className="editor-group">
        {field("diagnosis", true)}
        <div className="diagnosis-review">
          <p className="fine-print shared-diagnosis-label" hidden={draft.diagnosisReviewRequired}>Shared across the report</p>
          <p role="status" className="fine-print" aria-hidden={!draft.diagnosisReviewRequired}>
            Specimen information has changed. Review the shared diagnosis to ensure it remains accurate.
          </p>
          <button type="button" className="button secondary compact"
            aria-hidden={!draft.diagnosisReviewRequired} disabled={!draft.diagnosisReviewRequired}
            onClick={() => update(previous => ({ ...previous, diagnosisReviewRequired: false }))}>Acknowledge Diagnosis review</button>
        </div>
        {field("clinical_information", true)}
      </div>
      {selected && <section className="editor-group"><h3 className="report-group-title">Specimen findings</h3>
        {field("gross_description", true)}
        {field("microscopic_description", true)}
        {optionalFindings.map(section => <OptionalFindingField key={section} specimen={selected} section={section}
          update={update} hasSavedForm={sectionContributions(draft, selected.id, section).length > 0}
          openTemplate={section === "immunohistochemistry" ? () => onTemplate(section) : undefined} />)}
      </section>}
      <section className="editor-group"><h3 className="report-group-title">Report details</h3>{field("comments")}
        <Field label="Reporting pathologist"><input value={draft.pathologist}
          onChange={event => update(previous => ({ ...previous, pathologist: event.target.value }))} /></Field>
      </section>
    </div>
  </section>;
}

export function App({ initialDraft = null }: { initialDraft?: Draft | null } = {}) {
  const [readingSize, setReadingSize] = useState(initialReadingSize);
  const [draft, setDraft] = useState<Draft | null>(initialDraft);
  const [view, setView] = useState<"reports" | "search" | "patient">("reports");
  const [patient, setPatient] = useState<PatientRecord>();
  const [reports, setReports] = useState<ReportSummary[]>([]);
  const [revision, setRevision] = useState<number>();
  const [savedNotice, setSavedNotice] = useState(false);
  const [selectedId, setSelectedId] = useState(initialDraft?.specimens[0]?.id ?? "");
  const [dirty, setDirty] = useState(false);
  const [modal, setModal] = useState<EditorModal>(null);
  const [target, setTarget] = useState<{ specimenId: string; section: Section } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [catalog, setCatalog] = useState<SpecimenName[]>([]);
  const activeRequest = useRef(false);
  const [specimenAction, setSpecimenAction] = useState<{ id: string; action: SpecimenAction } | null>(null);
  const [removal, setRemoval] = useState<{ draft: Draft; selectedId: string; dirty: boolean } | null>(null);
  const cancelSpecimenAction = useRef<HTMLButtonElement>(null);
  const selected = draft?.specimens.find(item => item.id === selectedId);
  const actionSpecimen = specimenAction && draft?.specimens.find(item => item.id === specimenAction.id);
  const targetSpecimen = target ? draft?.specimens.find(item => item.id === target.specimenId) : undefined;

  useEffect(() => {
    document.documentElement.dataset.reportReadingSize = readingSize;
  }, [readingSize]);

  function changeReadingSize(value: string) {
    if (!isReadingSize(value)) return;
    setReadingSize(value);
    try { window.localStorage.setItem(readingSizeKey, value); }
    catch { /* Storage can be unavailable in the browser. */ }
  }

  useEffect(() => {
    const controller = new AbortController();
    api<SpecimenName[]>("/specimen-names", { signal: controller.signal }).then(items => {
      if (!controller.signal.aborted) setCatalog(items);
    }).catch(() => { /* Manual specimen entry remains available. */ });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!dirty) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function close() {
    if (activeRequest.current) return;
    setModal(null);
    setError("");
  }

  function allowReplacement() {
    return !dirty || window.confirm("Discard the current unsaved draft? It is only stored in this session.");
  }

  function openDraft(record: StoredReport) {
    const next = restoreDraft(record.draft);
    setRemoval(null);
    setDraft(next);
    setSelectedId(next.specimens[0]?.id ?? "");
    setRevision(record.revision);
    setDirty(false);
    setSavedNotice(false);
    setView("reports");
    setModal(null);
  }

  async function perform(action: () => Promise<void>) {
    if (activeRequest.current) return;
    activeRequest.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      activeRequest.current = false;
      setBusy(false);
    }
  }

  function create(data: object) {
    if (!activeRequest.current && allowReplacement())
      void perform(async () => openDraft(await post<StoredReport>("/reports/drafts", data)));
  }

  function openExample() {
    if (!activeRequest.current && allowReplacement())
      void perform(async () => openDraft(await post<StoredReport>("/reports/example", {})));
  }

  function openPatient(id: string) {
    setModal(null);
    void perform(async () => {
      const [record, linkedReports] = await Promise.all([
        api<PatientRecord>(`/patients/${id}`), api<ReportSummary[]>(`/patients/${id}/reports`),
      ]);
      function refresh(current: Draft): Draft {
        return current.patientId !== record.id ? current : {
          ...current, givenNames: [record.first_name, record.middle_names].filter(part => part?.trim()).join(" "),
          familyName: record.last_name, birthDate: record.birth_date, sex: record.administrative_gender,
          identifiers: [{ system: laboratoryIdentifierSystem, value: record.laboratory_identifier }, ...record.external_identifiers],
        };
      }
      setDraft(current => current && refresh(current));
      setRemoval(current => current && { ...current, draft: refresh(current.draft) });
      setPatient(record);
      setReports(linkedReports);
      setView("patient");
    });
  }

  function openReport(id: string) {
    if (draft?.reportId === id) { setView("reports"); return; }
    if (!activeRequest.current && allowReplacement())
      void perform(async () => openDraft(await api<StoredReport>(`/reports/drafts/${id}`)));
  }

  function save() {
    if (!draft || revision === undefined) return;
    void perform(async () => {
      const stored = await put<StoredReport>(`/reports/drafts/${draft.reportId}`, { draft: serializeDraft(draft), revision });
      const canonical = restoreDraft(stored.draft);
      setDraft(current => current === draft ? canonical : current);
      setRevision(stored.revision);
      setRemoval(current => current && { ...current, dirty: true });
      setDirty(false);
      setSavedNotice(true);
    });
  }

  function update(edit: (draft: Draft) => Draft) {
    setRemoval(null);
    setDraft(previous => {
      if (!previous) return previous;
      const next = edit(previous);
      return { ...next, specimens: next.specimens.map(specimen =>
        specimen.findingsReviewRequired && !hasSpecimenFindings(next, specimen)
          ? { ...specimen, findingsReviewRequired: false } : specimen) };
    });
    setDirty(true);
    setSavedNotice(false);
  }

  function openNew() {
    setError("");
    if (view === "patient" && patient) setModal("new");
    else setView("search");
  }

  function focusSpecimen(id: string) {
    requestAnimationFrame(() => document.getElementById(id ? `select-specimen-${id}` : "add-specimen")?.focus());
  }

  function confirmSpecimenAction() {
    if (!draft || !specimenAction || !actionSpecimen) return;
    const { id, action } = specimenAction;
    const next = changeDraftSpecimen(draft, id, action);
    if (action === "remove") {
      setRemoval({ draft, selectedId, dirty });
      const index = draft.specimens.findIndex(item => item.id === id);
      const nextId = selectedId === id ? next.specimens[Math.min(index, next.specimens.length - 1)]?.id ?? "" : selectedId;
      setSelectedId(nextId);
      focusSpecimen(nextId);
    } else {
      setRemoval(null);
    }
    setDraft(next);
    setDirty(true);
    setSpecimenAction(null);
  }

  function undoRemoval() {
    if (!removal) return;
    setDraft(removal.draft);
    setSelectedId(removal.selectedId);
    setDirty(removal.dirty);
    setRemoval(null);
    focusSpecimen(removal.selectedId);
  }

  return <>
    <header className="topbar"><div className="topbar-inner">
      <a className="brand" href="#workspace" aria-label="PathoDesk"><Logo decorative /></a>
      <nav aria-label="Main navigation">
        <a href="#workspace" aria-current={view === "reports" ? "page" : undefined} onClick={() => { if (!busy) { setError(""); setView("reports"); } }}><Icon name="file" size={16} /> Reports</a>
        <button type="button" disabled={busy} aria-current={view !== "reports" ? "page" : undefined}
          onClick={() => { setError(""); setView("search"); }}><Icon name="user" size={16} /> Patients</button>
        <button type="button" onClick={() => setModal("library")}><Icon name="template" size={16} /> Templates</button>
        <button type="button" onClick={() => setModal("settings")}>Settings</button>
      </nav>
      <button className="button primary nav-new" type="button" onClick={openNew} disabled={busy}><Icon name="plus" size={17} /> New report</button>
    </div></header>
    <main className="workspace" id="workspace">
      <div className="workspace-heading">
        <div><p className="breadcrumb">Reports{draft && <><Icon name="chevron" size={13} /> {draft.accession}</>}</p>
          <h1>{view === "search" ? "Patients" : view === "patient" && patient ? patientName(patient) : draft ? "Report editor" : "Reports"}</h1>
          {view === "reports" && draft && <p className="workspace-subtitle">{draft.example ? "Synthetic example" : `Accession ${draft.accession}`}</p>}
        </div>
        {view === "reports" && draft && <div className="workspace-actions"><span className="draft-label">Draft</span>
          {revision !== undefined && <button className="button secondary" onClick={save} disabled={busy || !dirty}>Save for this session</button>}
          <button className="button secondary" onClick={() => setModal("preview")}><Icon name="eye" size={17} /> Preview report</button>
        </div>}
      </div>
      <div className="session-notice"><Icon name="info" size={17} />
        <p><strong>Temporary session.</strong> Use synthetic data only. Patients and saved reports are lost when the backend restarts.</p></div>
      {view === "search" && <PatientSearch select={openPatient} register={() => setModal("register")} />}
      {view === "patient" && patient && <PatientRecordView patient={patient} reports={reports} edit={() => setModal("editPatient")}
        create={openNew} open={openReport} back={() => setView("search")} />}
      {!modal && <ErrorText message={error} />}
      {view === "reports" && savedNotice && !dirty && <p role="status">Saved for this session.</p>}
      {view === "reports" && !draft && <section className="panel welcome" aria-labelledby="welcome-title">
        <span className="welcome-icon section-icon"><Icon name="file" size={28} /></span>
        <h2 id="welcome-title">Start a pathology report</h2>
        <p>Create a draft for a synthetic case or open an example with two specimens.</p>
        <div className="welcome-actions">
          <button className="button primary" onClick={openNew} disabled={busy}><Icon name="plus" size={16} /> New report</button>
          <button className="button secondary" onClick={openExample} disabled={busy}>Open synthetic example <Icon name="arrow" size={16} /></button>
        </div>
      </section>}
      {view === "reports" && removal && <div className="specimen-undo">
        <p role="status">Specimen removed. Undo is available until the next draft edit.</p>
        <button type="button" className="button secondary" onClick={undoRemoval}>Undo removal</button>
      </div>}
      {view === "reports" && draft && <div className="workspace-grid" inert={busy}>
        <Metadata draft={draft} selected={selected} select={setSelectedId} update={update} catalog={catalog}
          add={() => setModal("specimen")} onSpecimenAction={(id, action) => setSpecimenAction({ id, action })}
          openPatient={revision === undefined ? undefined : () => openPatient(draft.patientId)} />
        <ReportEditor draft={draft} selected={selected} update={update} onTemplate={section =>
          setTarget({ specimenId: selected?.id ?? "", section })} />
      </div>}
    </main>
    {modal === "new" && patient && <NewReport close={close} create={create} pending={busy} error={error} patient={patient} />}
    {(modal === "register" || modal === "editPatient") && <PatientForm patient={modal === "editPatient" ? patient : undefined}
      close={close} saved={openPatient} select={openPatient} />}
    {modal === "specimen" && draft && <AddSpecimen close={close} specimens={draft.specimens} add={specimen => {
      update(previous => ({ ...previous, specimens: [...previous.specimens, specimen] }));
      setSelectedId(specimen.id); close();
    }} />}
    {modal === "preview" && draft && <ReportPreview draft={draft} close={close} />}
    {modal === "library" && <TemplateLibrary close={close} />}
    {specimenAction && actionSpecimen && <Modal
      title={specimenAction.action === "reset" ? "Reset specimen" : "Remove specimen"}
      subtitle={[specimenLabel(actionSpecimen), actionSpecimen.specimen_name.trim()].filter(Boolean).join(" · ")}
      close={() => setSpecimenAction(null)} size="small-modal" initialFocus={cancelSpecimenAction}>
      <div className="modal-scroll">
        <p>{specimenAction.action === "reset"
          ? "Clear this specimen’s findings, optional sections, saved specimen templates and review indication. Its identity, metadata and shared report content and templates will remain."
          : "Remove this specimen, its draft findings, and its specimen-owned template forms. Shared report content, shared template forms, and other specimens will remain."}</p>
        {draft && reportTextOrNull(draft.sections.diagnosis) !== null &&
          (specimenAction.action === "remove" || hasSpecimenFindings(draft, actionSpecimen)) &&
          <p className="fine-print">The shared Diagnosis will remain and may require review.</p>}
      </div>
      <footer className="modal-footer">
        <button type="button" ref={cancelSpecimenAction} className="button secondary" onClick={() => setSpecimenAction(null)}>Cancel</button>
        <button type="button" className="button destructive" onClick={confirmSpecimenAction}>
          {specimenAction.action === "reset" ? "Reset specimen" : "Remove specimen"}
        </button>
      </footer>
    </Modal>}
    {modal === "settings" && <Modal title="Settings" close={close} size="small-modal">
      <div className="modal-scroll form-stack">
        <Field label="Report reading size"><select value={readingSize} onChange={event => changeReadingSize(event.target.value)}>
          <option value="compact">Compact</option>
          <option value="comfortable">Comfortable (default)</option>
          <option value="large">Large</option>
          <option value="extra-large">Extra large</option>
        </select></Field>
        <p className="fine-print">Applies to the on-screen report editor and preview.</p>
        <p className="reading-size-sample">I l 1 · O 0 · 1.25 mm</p>
      </div>
      <footer className="modal-footer"><button type="button" className="button secondary" onClick={close}>Done</button></footer>
    </Modal>}
    {target && draft && <TemplateDialog specimen={targetSpecimen} specimens={draft.specimens} section={target.section}
      current={sectionText(draft, target.specimenId, target.section)} onClose={() => setTarget(null)}
      contributions={sectionContributions(draft, target.specimenId, target.section)}
      onCommit={command => {
        const next = commitTemplate(draft, target.specimenId, target.section, command);
        setRemoval(null);
        setDraft(next);
        setDirty(true);
        setTarget(null);
      }} />}
  </>;
}
```

**Source** [`frontend/src/SpecimenNameField.tsx`](frontend/src/SpecimenNameField.tsx#L1)

```tsx
import { useId, useState } from "react";
import type { SpecimenName } from "./report";
import { Field } from "./ui";

function distance(first: string, second: string): number {
  const rows = Array.from({ length: first.length + 1 }, (_, row) =>
    Array.from({ length: second.length + 1 }, (_, column) => row === 0 ? column : column === 0 ? row : 0));
  for (let row = 1; row <= first.length; row++) {
    for (let column = 1; column <= second.length; column++) {
      rows[row][column] = Math.min(rows[row - 1][column] + 1, rows[row][column - 1] + 1,
        rows[row - 1][column - 1] + Number(first[row - 1] !== second[column - 1]));
      if (row > 1 && column > 1 && first[row - 1] === second[column - 2] && first[row - 2] === second[column - 1]) {
        rows[row][column] = Math.min(rows[row][column], rows[row - 2][column - 2] + 1);
      }
    }
  }
  return rows[first.length][second.length];
}

function score(name: string, query: string): number {
  if (!query || name === query) return 0;
  if (name.startsWith(query)) return 1;
  if (name.includes(query)) return 2;
  const words = name.split(/[\s-]+/);
  const scores = query.split(/[\s-]+/).filter(Boolean).map(token => {
    if (words.some(word => word.startsWith(token))) return 0;
    if (words.some(word => word.includes(token))) return 1;
    const tolerance = token.length >= 7 ? 2 : token.length >= 3 ? 1 : 0;
    return Math.min(...words.map(word => {
      if (!tolerance || Math.abs(word.length - token.length) > tolerance) return Infinity;
      const edits = distance(token, word);
      return edits <= tolerance ? 3 + edits : Infinity;
    }));
  });
  return scores.length ? 3 + scores.reduce((sum, item) => sum + item, 0) : Infinity;
}

export function SpecimenNameField({ value, catalog, onEdit, onSelect }: {
  value: string; catalog: SpecimenName[]; onEdit: (name: string) => void; onSelect: (entry: SpecimenName) => void;
}) {
  const [pending, setPending] = useState<string | null>(null);
  return <SearchableField label="Specimen name" suggestionsLabel="Specimen suggestions"
    value={pending ?? value} catalog={catalog} onEdit={setPending}
    onSelect={entry => { setPending(null); onSelect(entry); }}
    onFinish={() => {
      if (pending !== null && pending !== value) onEdit(pending);
      setPending(null);
    }}
    onCancel={() => setPending(null)} />;
}

export function SearchableField<T extends { name: string }>({ label, suggestionsLabel, value, catalog, onEdit, onSelect, onFinish, onCancel }: {
  label: string; suggestionsLabel: string; value: string; catalog: readonly T[];
  onEdit: (name: string) => void; onSelect: (entry: T) => void;
  onFinish?: () => void; onCancel?: () => void;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const query = value.trim().toLowerCase().replace(/\s+/g, " ");
  const matches = catalog.map(entry => ({ entry, rank: score(entry.name.toLowerCase(), query) }))
    .filter(item => Number.isFinite(item.rank))
    .sort((a, b) => a.rank - b.rank || (query ? a.entry.name.length - b.entry.name.length : 0)
      || a.entry.name.localeCompare(b.entry.name));
  const visible = open && matches.length > 0;

  function choose(entry: T) {
    onSelect(entry);
    setOpen(false);
    setActive(-1);
  }

  return <div className="specimen-name-field">
    <Field label={label}><input role="combobox" aria-autocomplete="list" aria-expanded={visible}
      aria-controls={visible ? listId : undefined}
      aria-activedescendant={visible && matches[active] ? `${listId}-${active}` : undefined}
      autoComplete="off" value={value}
      onChange={event => { onEdit(event.target.value); setActive(-1); setOpen(true); }}
      onFocus={() => setOpen(true)}
      onClick={() => setOpen(true)}
      onBlur={() => { setOpen(false); setActive(-1); onFinish?.(); }}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === "Escape") { setOpen(false); setActive(-1); onCancel?.(); }
        if ((event.key === "ArrowDown" || event.key === "ArrowUp") && matches.length) {
          event.preventDefault();
          setOpen(true);
          const next = event.key === "ArrowDown" ? Math.min(active + 1, matches.length - 1)
            : active < 0 ? matches.length - 1 : Math.max(active - 1, 0);
          setActive(next);
          requestAnimationFrame(() => document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: "nearest" }));
        }
        if (event.key === "Enter" && visible && matches[active]) {
          event.preventDefault();
          choose(matches[active].entry);
        } else if (event.key === "Enter" && onFinish) {
          event.preventDefault();
          setOpen(false);
          setActive(-1);
          onFinish();
        }
      }} /></Field>
    {visible && <ul id={listId} role="listbox" aria-label={suggestionsLabel}>
      {matches.map(({ entry }, index) => <li key={entry.name} id={`${listId}-${index}`} role="option"
        aria-selected={index === active} onMouseDown={event => event.preventDefault()}
        onClick={() => choose(entry)}>{entry.name}</li>)}
    </ul>}
  </div>;
}
```

**Source** [`frontend/src/SpecimenList.tsx`](frontend/src/SpecimenList.tsx#L1)

```tsx
import { useEffect, useId, useRef, useState } from "react";
import type { Specimen } from "./report";
import { Icon } from "./ui";

export type SpecimenAction = "reset" | "remove";

export function specimenLabel(specimen: Specimen): string {
  return `Specimen ${specimen.identifier || "(unlabelled)"}`;
}

function SpecimenActions({ specimen, onAction }: {
  specimen: Specimen; onAction: (action: SpecimenAction) => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const label = `Actions for specimen ${specimen.identifier || "(unlabelled)"}`;

  useEffect(() => {
    if (!open) return;
    document.getElementById(id)?.scrollIntoView({ block: "nearest" });
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [id, open]);

  function choose(action: SpecimenAction) {
    trigger.current?.focus();
    setOpen(false);
    onAction(action);
  }

  return <div className="specimen-actions" ref={root}
    onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}
    onKeyDown={event => {
      if (open && event.key === "Escape") {
        event.preventDefault();
        trigger.current?.focus();
        setOpen(false);
      }
    }}>
    <button ref={trigger} className="icon-button specimen-actions-trigger" type="button" aria-label={label}
      title={label} aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>
      <Icon name="more" size={18} />
    </button>
    {open && <div className="specimen-actions-options" id={id} role="group" aria-label={label}>
      <button type="button" className="button secondary" onClick={() => choose("reset")}>Reset specimen</button>
      <button type="button" className="button secondary specimen-remove" onClick={() => choose("remove")}>Remove specimen</button>
    </div>}
  </div>;
}

export function SpecimenList({ specimens, selectedId, select, onAction }: {
  specimens: Specimen[]; selectedId?: string; select: (id: string) => void;
  onAction: (id: string, action: SpecimenAction) => void;
}) {
  return <ul className="specimen-list" aria-label="Case specimens">
    {specimens.map(specimen => {
      const active = specimen.id === selectedId;
      const name = specimen.specimen_name.trim();
      return <li key={specimen.id} className="specimen-row">
        <button id={`select-specimen-${specimen.id}`} className="specimen-select" type="button"
          aria-pressed={active} onClick={() => select(specimen.id)}>
          <span className="specimen-id" aria-hidden="true">{specimen.identifier || "—"}</span>
          <span className="specimen-row-label">
            <strong title={name || undefined}>{name || specimenLabel(specimen)}</strong>
            <small>{name ? specimenLabel(specimen) : "Details pending"}</small>
          </span>
          {active && <span className="specimen-selected-mark"><Icon name="check" size={14} /></span>}
        </button>
        <SpecimenActions specimen={specimen} onAction={action => onAction(specimen.id, action)} />
      </li>;
    })}
  </ul>;
}
```

## 11. Clinical report validation and rendering

The editor submits `reportSnapshot(draft)` to clinical validation. The A4 renderer and print portal use the returned clinical object for that specific draft reference. Pending, failed or superseded responses leave no printable document. Request cleanup aborts in-flight validation and the response handler checks the abort signal. The Python renderer operates on a validated `PathologyReport`, selects the same case and matches findings by specimen UUID. The different layouts preserve case-wide content once and use specimen order. A4 displays the designated primary identifier. Plain text lists every identifier and namespace. Both show unsigned draft status even when a signature and timestamp pair is retained as unverified metadata. Draft review flags, internal UUIDs, template inputs and location metadata do not appear in the rendered document.

**Source** [`pathodesk/reporting.py`](pathodesk/reporting.py#L1)

```python
"""Render supplied report content in a predictable plain-text layout."""

from uuid import UUID

from .models import PathologyReport, SpecimenFindings


def _append_section(lines: list[str], title: str, content: str | None) -> None:
    if content is not None:
        lines.extend(("", title, content))


def _append_specimen_section(
    lines: list[str], report: PathologyReport, findings_by_id: dict[UUID, SpecimenFindings],
    field: str, title: str,
) -> None:
    entries = []
    for specimen in report.case.specimens:
        findings = findings_by_id.get(specimen.id)
        if findings is not None and (text := getattr(findings, field)) is not None:
            entries.append(f"Specimen {specimen.identifier}\n{text}")
    if entries:
        _append_section(lines, title, "\n\n".join(entries))


def render_report(report: PathologyReport) -> str:
    case = report.case
    patient = report.patient
    display_name = " ".join(filter(None, (patient.given_names.strip(), patient.family_name.strip())))
    lines = ["PATHOLOGY REPORT", "", f"Patient: {display_name}"]
    for identifier in patient.identifiers:
        lines.append(f"Patient identifier: {identifier.value} ({identifier.system})")
    if patient.birth_date is not None:
        lines.append(f"Date of birth: {patient.birth_date.isoformat()}")
    if patient.administrative_gender is not None:
        lines.append(f"Administrative gender: {patient.administrative_gender.capitalize()}")
    lines.append(f"Accession number: {case.accession_number}")
    if case.requesting_service is not None:
        lines.append(f"Requesting service: {case.requesting_service}")
    if case.requesting_physician is not None:
        lines.append(f"Requesting physician: {case.requesting_physician}")
    if case.date_received is not None:
        lines.append(f"Date received: {case.date_received.isoformat()}")
    if report.report_date is not None:
        lines.append(f"Report date: {report.report_date.isoformat()}")

    findings_by_id = {entry.specimen_id: entry for entry in report.specimen_findings}
    for specimen in case.specimens:
        lines.extend((
            "",
            f"Specimen {specimen.identifier}",
        ))
        if specimen.specimen_name:
            lines.append(f"Specimen name: {specimen.specimen_name}")
        else:
            lines.extend((f"Type: {specimen.specimen_type}", f"Anatomical source: {specimen.anatomical_source}"))
        if specimen.collection_date is not None:
            lines.append(f"Collection date: {specimen.collection_date.isoformat()}")
        if specimen.fixative_preservation is not None:
            lines.append(f"Fixative / preservation: {specimen.fixative_preservation}")
    _append_section(lines, "Diagnosis", report.diagnosis)
    _append_section(lines, "Clinical information", report.clinical_information)
    _append_specimen_section(lines, report, findings_by_id, "gross_description", "Gross description")
    _append_specimen_section(lines, report, findings_by_id, "microscopic_description", "Microscopic description")
    _append_specimen_section(lines, report, findings_by_id, "immunohistochemistry", "Immunohistochemistry")
    _append_specimen_section(lines, report, findings_by_id, "special_stains", "Special stains")
    _append_specimen_section(lines, report, findings_by_id, "molecular_studies", "Molecular studies")
    _append_section(lines, "Comments", report.comments)
    lines.extend(("", f"Reporting pathologist: {report.reporting_pathologist}"))
    if report.pathologist_title is not None:
        lines.append(f"Professional title: {report.pathologist_title}")
    lines.append("Status: Draft (unsigned)")
    if report.finalized_at is not None:
        lines.extend((
            f"Recorded signature (unverified): {report.signature}",
            f"Recorded finalization timestamp (unverified): {report.finalized_at.isoformat()}",
        ))
    return "\n".join(lines)
```

**Source** [`frontend/src/ReportPreview.tsx`](frontend/src/ReportPreview.tsx#L1)

```tsx
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { errorMessage, post } from "./api";
import { administrativeSexLabels, optionalFindings, primaryPatientIdentifier, reportSnapshot, sectionNames, type Draft, type ReportSnapshot } from "./report";
import { ErrorText, Modal } from "./ui";
import "./reportDocument.css";

const hospital = {
  name: "Example Hospital",
  department: "Department of Pathology",
  institute: "Institute of Pathology",
  address: ["123 Example Street", "00000 Example City"],
  telephone: "+00 000 000000",
  fax: "+00 000 000001",
  email: "pathology@example.org",
};
const documentTitle = "Surgical Pathology Report";

function dateLabel(value?: string | null) {
  return value?.slice(0, 10).split("-").reverse().join("/");
}

function Detail({ label, value }: { label: string; value?: string | null }) {
  return value ? <div><dt>{label}</dt><dd>{value}</dd></div> : null;
}

function ClinicalSection({ title, text, caseWide = false }: { title: string; text?: string | null; caseWide?: boolean }) {
  if (text == null) return null;
  return <section className="document-section">
    <h3>{title}{caseWide && " (case-wide)"}</h3>
    <p className="document-clinical-text">{text}</p>
  </section>;
}

function ReportDocument({ report, generated, children }: { report: ReportSnapshot; generated: string; children?: ReactNode }) {
  const { patient } = report;
  const selectedCase = patient.cases.find(item => item.id === report.case_id)!;
  const findings = new Map(report.specimen_findings.map(item => [item.specimen_id, item]));
  const patientName = [patient.family_name.trim(), patient.given_names.trim()].filter(Boolean).join(", ");
  const date = dateLabel(report.report_date);
  const clinical = <ClinicalSection title="Clinical information" text={report.clinical_information} caseWide />;
  return <article className="report-preview">
    <header className="document-letterhead">
      <div><strong>{hospital.name}</strong><div>{hospital.department}</div><div>{hospital.institute}</div></div>
      <address>{hospital.address.map(line => <div key={line}>{line}</div>)}
        <div>Telephone: {hospital.telephone}</div><div>Fax: {hospital.fax}</div><div>Email: {hospital.email}</div>
      </address>
    </header>
    <h1>{documentTitle}</h1>
    <p className="document-draft">Draft · Unsigned</p>
    <div className="document-information">
      <dl>
        <Detail label="Patient name" value={patientName} />
        <Detail label="Patient identifier" value={primaryPatientIdentifier(patient)?.value} />
        <Detail label="Date of birth" value={dateLabel(patient.birth_date)} />
        <Detail label="Sex (administrative)" value={patient.administrative_gender === null ? null : administrativeSexLabels[patient.administrative_gender]} />
      </dl>
      <dl>
        <Detail label="Accession number" value={selectedCase.accession_number} />
        <Detail label="Requesting service" value={selectedCase.requesting_service} />
        <Detail label="Requesting physician" value={selectedCase.requesting_physician} />
        <Detail label="Date received" value={dateLabel(selectedCase.date_received)} />
        <Detail label={date ? "Report date" : "Draft generation date"} value={date ?? generated} />
      </dl>
    </div>
    <ClinicalSection title="Diagnosis" text={report.diagnosis} />
    {clinical}
    {selectedCase.specimens.map(specimen => {
      const sections = findings.get(specimen.id);
      return <section key={specimen.id} className="document-specimen">
        <header>
          <h2>Specimen {specimen.identifier} — {specimen.specimen_name
            || [specimen.specimen_type, specimen.anatomical_source].filter(Boolean).join(" · ")}</h2>
          {specimen.collection_date && <p>Collection date: {dateLabel(specimen.collection_date)}</p>}
          {specimen.fixative_preservation && <p>Fixative / preservation: {specimen.fixative_preservation}</p>}
        </header>
        <ClinicalSection title="Gross description" text={sections?.gross_description} />
        <ClinicalSection title="Microscopic description" text={sections?.microscopic_description} />
        {optionalFindings.map(section =>
          <ClinicalSection key={section} title={sectionNames[section]} text={sections?.[section]} />)}
      </section>;
    })}
    <ClinicalSection title="Comment" text={report.comments} caseWide />
    <section className="document-authorization">
      <h2>Authorization</h2>
      <dl>
        <Detail label="Reporting pathologist" value={report.reporting_pathologist} />
        <Detail label="Professional title" value={report.pathologist_title} />
        <Detail label="Signature or authorization" value="Unsigned draft" />
        <Detail label="Recorded signature (unverified)" value={report.signature} />
        <Detail label="Recorded finalization timestamp (unverified)" value={report.finalized_at} />
      </dl>
    </section>
    {children}
  </article>;
}

// Encode every character so report identifiers cannot alter the printed CSS.
function printString(value: string) {
  return `"${Array.from(value, char => `\\${char.codePointAt(0)!.toString(16)} `).join("")}"`;
}

export function ReportPreview({ draft, close }: { draft: Draft; close: () => void }) {
  const [result, setResult] = useState<{ source: Draft; report: ReportSnapshot } | { source: Draft; error: string } | null>(null);
  const [generated] = useState(() => new Intl.DateTimeFormat("en-GB").format(new Date()));
  const current = result?.source === draft ? result : null;
  const report = current && "report" in current ? current.report : null;
  const error = current && "error" in current ? current.error : "";
  const institution = `${hospital.name} — ${hospital.department}`;
  const identifier = `Patient identifier: ${report ? primaryPatientIdentifier(report.patient)?.value ?? "" : ""}`;
  useEffect(() => {
    const controller = new AbortController();
    post<{ valid: true; report: ReportSnapshot }>("/reports/validate", reportSnapshot(draft), controller.signal)
      .then(({ valid, report }) => {
        if (controller.signal.aborted) return;
        if (valid !== true || !report) throw new Error("The local API did not return a validated report.");
        setResult({ source: draft, report });
      })
      .catch(cause => { if (!controller.signal.aborted) setResult({ source: draft, error: errorMessage(cause) }); });
    return () => controller.abort();
  }, [draft]);
  useEffect(() => {
    const previous = document.title;
    document.title = documentTitle;
    return () => { document.title = previous; };
  }, []);

  const accession = report?.patient.cases.find(item => item.id === report.case_id)?.accession_number ?? draft.accession;
  return <Modal title="Report preview" subtitle={accession} close={close} size="report-preview-modal">
    <div className="modal-scroll document-viewport">
      {report ? <ReportDocument report={report} generated={generated}>
        <footer className="document-footer"><span>{institution}</span><span>{identifier}</span></footer>
      </ReportDocument> : error ? <ErrorText message={error} /> : <p role="status">Validating draft and preparing preview…</p>}
    </div>
    <footer className="modal-footer">
      <button className="button secondary" onClick={close}>Back to report</button>
      <button className="button primary" disabled={!report} onClick={() => { if (report) window.print(); }}>Print / Save PDF</button>
    </footer>
    {report && createPortal(<div className="report-print">
      <style>{`@media print { @page pathology {
        @bottom-left { content: ${printString(`${institution}\n${identifier}`)}; white-space: pre; }
      } }`}</style>
      <ReportDocument report={report} generated={generated} />
    </div>, document.body)}
  </Modal>;
}
```

**Source** [`frontend/src/api.ts`](frontend/src/api.ts#L1)

```typescript
export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly detail: unknown) {
    super(message);
  }
}

export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, options);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new Error("Could not reach the local PathoDesk API. Check that the backend is running.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) {
    if (typeof data?.detail === "string") throw new ApiError(data.detail, response.status, data.detail);
    if (Array.isArray(data?.detail)) {
      throw new Error(data.detail.map((issue: { loc: (string | number)[]; msg: string }) => {
        const field = issue.loc.at(-1);
        const labels: Record<string, string> = {
          given_names: "First name", family_name: "Last name", first_name: "First name", last_name: "Last name",
          middle_names: "Middle names", reporting_pathologist: "Reporting pathologist",
          birth_date: "Date of birth", administrative_gender: "Sex",
          accession_number: "Accession number", requesting_service: "Requesting service", specimen_type: "Specimen type",
          requesting_physician: "Requesting physician", date_received: "Date received", fixative_preservation: "Fixative / preservation",
          anatomical_source: "Anatomical source", specimen_name: "Specimen name", collection_date: "Collection date",
          identifier: "Specimen identifier", value: "Patient identifier",
        };
        const message = issue.msg.replace(/^Value error, /, "")
          .replace("String should have at least 1 character", "Enter a value");
        return field && field !== "body" ? `${labels[field] ?? String(field).replaceAll("_", " ")}: ${message}` : message;
      }).join("\n"));
    }
    throw new ApiError("The local API could not complete this request. Check that the backend is running and try again.",
      response.status, data?.detail);
  }
  return data as T;
}

export function post<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  return api<T>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
}

export function put<T>(path: string, body: unknown): Promise<T> {
  return api<T>(path, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

export const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "The request failed.";
```

**Source** [`frontend/src/reportDocument.css`](frontend/src/reportDocument.css#L64)

```css
@media print {
  body > #root { display: none; }
  body:has(> .report-print) { background: white; }
  .report-print { display: block; }
  .report-print .report-preview { page: pathology; display: block; width: auto; min-height: 0; margin: 0; padding: 0; }
  .document-letterhead, .document-information, .document-specimen header, .document-authorization {
    break-inside: avoid;
  }
  .report-preview :is(h1, h2, h3), .document-specimen header { break-after: avoid; }
  .document-clinical-text { orphans: 2; widows: 2; }
}
```

## 12. Comprehensive field inventory

The tables describe current properties. Column headings identify Python, TypeScript and wire names. A wire name with a `draft / clinical` distinction refers to two actual paths. `D` means the structural working draft, `C` the validated clinical representation. Required means a property or an invariant of the decoded object. Defaults listed here are backend model defaults unless marked editor. `—` means the field is absent from that representation. Field ownership, origin, storage, and persistence recommendation apply to each row as specified by its group and row notes. Proposed persistence describes information to consider during design.

### Registered patient core and private fields

`RegisteredPatient` owns the independent record. Required demographics are first name, last name and birth date. Optional registration fields are middle names, administrative sex, external identifiers, street and second address lines, postal code, city, region, country, telephone, email and multiline comments. System-managed fields are UUID, laboratory_identifier, created_at, modified_at and revision. The independent update operation preserves identity and associations. Optional identifiers remain unchanged when omitted from an update, and the UI sends the complete list when editing them. Private address, contact and comment fields remain in the canonical record only.

### Patient and identifiers

Owned by the patient. Source [Python clinical model](pathodesk/models.py), [draft model](pathodesk/drafts.py), [editor](frontend/src/report.ts) and [mapping](frontend/src/draftSerialization.ts). Present in the active draft and in clinical projections. Recommend preserving all rows and identifier order or the eventual primary-selection policy. The ID is generated at creation, identifiers are entered or supplied by the backend, names and demographics are entered.

| Meaning | Python | TypeScript | Wire | Type | D / C requirement, defaults and validation |
| --- | --- | --- | --- | --- | --- |
| Identity | id | patientId | patient.id | UUID | Required in both, no default, distinct from other entity IDs. |
| Identifiers | identifiers | identifiers | patient.identifiers | ordered collection | D defaults empty; C requires at least one, unique system/value pairs. |
| Namespace | system | system | patient.identifiers[].system | string | Required for each entry, absolute namespace URI. Registry projections include the generated laboratory namespace. |
| Identifier value | value | value | patient.identifiers[].value | string | Required per entry, raw including blank in D; trimmed nonblank label in C, leading zeros retained. |
| Given names | given_names | givenNames | patient.given_names | string | D defaults empty; C requires both name properties and a populated component, no line breaks. |
| Family name | family_name | familyName | patient.family_name | string | Same as given names, full compound form retained. |
| Date of birth | birth_date | birthDate | patient.birth_date | date/null | Optional both, null, empty editor control, ISO calendar date in D. |
| Administrative sex | administrative_gender | sex | patient.administrative_gender | female/male/other/unknown/null | Optional both, null is unspecified and distinct from unknown. |

### Case and specimen records

Case owns its labels, metadata and ordered specimen collection. The patient owns its case collection in the clinical model. The selected case is projected into the current draft. Specimen metadata is entered or catalog-selected. Case and specimen IDs are allocated at creation. Sources [clinical](pathodesk/models.py), [draft](pathodesk/drafts.py), [editor](frontend/src/report.ts), [mapping](frontend/src/draftSerialization.ts). Store the associated records and order in the future. Preserve the observed and confirmed specimen names separately. Final handling of the legacy type/site pair is a design decision.

| Meaning | Python | TypeScript | Wire D / C | Type | D / C requirement, defaults and validation |
| --- | --- | --- | --- | --- | --- |
| Selected case identity | DraftCase.id / Case.id | caseId | case.id / patient.cases[].id, case_id | UUID | Required in both; C selector must resolve to a case of that patient. |
| Clinical case collection | Patient.cases | ReportSnapshot.patient.cases | — / patient.cases | ordered Case[] | D uses one case object. C defaults empty at Patient level, but report must resolve its selected case. |
| Business accession | accession_number | accession | case.accession_number / patient.cases[].accession_number | string | D defaults empty; C nonblank trimmed label, unique among patient's cases. |
| Requesting service | requesting_service | requestingService | case.requesting_service / patient.cases[].requesting_service | string/null | Optional both, null. D raw, C trimmed single-line label. |
| Requesting physician | requesting_physician | requestingPhysician | case.requesting_physician / patient.cases[].requesting_physician | string/null | Same as requesting service. |
| Lab receipt | date_received | dateReceived | case.date_received / patient.cases[].date_received | date/null | Optional both; null; no cross-date chronology rule. |
| Ordered specimens | specimens | specimens | case.specimens / patient.cases[].specimens | Specimen[] | Defaults empty; stable order, unique specimen UUIDs and clinical display labels within a case. |
| Specimen identity | id | id | specimens[].id | UUID | Required in both; clinical specimens cannot reuse IDs across the patient's cases. |
| Specimen label | identifier | identifier | specimens[].identifier | string | D defaults empty; C nonblank trimmed label, unique in case. |
| Editable specimen name | specimen_name | specimen_name | specimens[].specimen_name | string/null | D defaults empty; C defaults null and requires a name or both legacy fields. |
| Confirmed catalog name | template_specimen_name | template_specimen_name | specimens[].template_specimen_name | string/null | Optional both, null. In C must match the specimen name after case and whitespace normalization. |
| Legacy type | specimen_type | specimen_type | specimens[].specimen_type | string/null | Optional both, null; part of legacy pair used for name fallback and interoperability context. |
| Legacy site | anatomical_source | anatomical_source | specimens[].anatomical_source | string/null | Same as legacy type. |
| Collection date | collection_date | collection_date | specimens[].collection_date | date/null | Optional both, null or blank editor control. |
| Fixative/preservation | fixative_preservation | fixative_preservation | specimens[].fixative_preservation | string/null | Optional both, null, raw draft label and clinical trimmed label. |
| Optional editor activation | expanded_findings | expandedFindings | specimens[].expanded_findings / — | ordered option strings | Draft only, defaults empty; IHC, special stains or molecular studies. Origin is an editor toggle. Consider retaining it for faithful draft restoration. |
| Unresolved findings review | findings_review_required | findingsReviewRequired | specimens[].findings_review_required / — | bool | Draft only, strict false default. Derived from confirmed identity correction and reviewed by explicit action. Retain the unresolved requirement for future authorization. |

Case and specimen wire paths in the table are relative to the owning case where useful.

### Report, findings and authorization metadata

The report owns shared content. Clinical specimen findings identify their specimen within the selected case. In the draft they live in the specimen's sections object. Findings are user-entered or explicitly inserted template text. Sources [clinical](pathodesk/models.py), [draft](pathodesk/drafts.py), [editor](frontend/src/report.ts). Preserve report identity, clinical content, scope and ordered association. Define genuine authorization separately from prototype metadata.

| Meaning | Python | TypeScript | Wire D / C | Type | D / C requirement, defaults and validation |
| --- | --- | --- | --- | --- | --- |
| Report identity | id | reportId | id | UUID | Required both, generated at creation and distinct from related record IDs. |
| Reporting pathologist | reporting_pathologist | pathologist | reporting_pathologist | string | D defaults empty; C requires trimmed nonblank label. |
| Professional title | pathologist_title | pathologistTitle | pathologist_title | string/null | Optional both, null; C label validation. |
| Report date | report_date | reportDate | report_date | date/null | Optional both, null. A4 draft generation date is derived presentation when absent. |
| Recorded signature | signature | signature | signature | string/null | Optional both, null. C requires pairing with finalized_at, and treats it as unverified. |
| Recorded finalization time | finalized_at | finalizedAt | finalized_at | timestamp string/null | Optional both, null. D retains the original timezone-aware string; C validates a timezone-aware timestamp and serializes it canonically. |
| Clinical information | clinical_information | sections.clinical_information | sections.clinical_information / clinical_information | string/null | D defaults empty, C null; common narrative policy. |
| Comments | comments | sections.comments | sections.comments / comments | string/null | Same policy as Clinical information. |
| Specimen findings collection | SpecimenFindings and specimen_findings | specimens[].sections / ReportSnapshot.specimen_findings | specimens[].sections / specimen_findings | object / list | D defaults to empty section contents; C collection defaults empty, at most one entry per selected specimen. |
| Clinical findings link | specimen_id | specimen.id in D, specimen_id in C | owning specimen id / specimen_findings[].specimen_id | UUID | Required whenever C findings entry is present. D association is structural. |
| Diagnosis | diagnosis | sections.diagnosis | sections.diagnosis / diagnosis | string/null | D defaults empty, C null. Single report-owned narrative with optional authored specimen headings. |
| Diagnosis review | diagnosis_review_required | diagnosisReviewRequired | diagnosis_review_required / absent | bool | D defaults false. Specimen events trigger report-level review when shared Diagnosis may be affected. Acknowledgment leaves text unchanged. |
| Gross description | gross_description | sections.gross_description | sections.gross_description / specimen_findings[].gross_description | string/null | Same narrative policy. |
| Microscopic description | microscopic_description | sections.microscopic_description | sections.microscopic_description / specimen_findings[].microscopic_description | string/null | Same narrative policy. |
| Immunohistochemistry | immunohistochemistry | sections.immunohistochemistry | sections.immunohistochemistry / specimen_findings[].immunohistochemistry | string/null | Same narrative policy; optional editor. |
| Special stains | special_stains | sections.special_stains | sections.special_stains / specimen_findings[].special_stains | string/null | Same narrative policy; optional editor. |
| Molecular studies | molecular_studies | sections.molecular_studies | sections.molecular_studies / specimen_findings[].molecular_studies | string/null | Same narrative policy; optional editor. |
| Synthetic source marker | is_example | example | is_example / — | bool | Draft-only, false default. Derived from example loading. Retain a synthetic marker when needed for test isolation. |

Legacy clinical ingress accepts `clinical_history`, `clinical_findings` and `diagnostic_summary` as optional narrative inputs. They have no draft or UI properties and are merged into current fields by `PathologyReport.preserve_legacy_content`. Preserve content in the canonical destination instead of adding duplicate fields. Common narrative policy maps blank text to null in C and preserves nonblank content verbatim, including leading and trailing meaningful spacing, line breaks and Unicode.

### Confirmed template contributions

Source [draft contract](pathodesk/drafts.py), [TypeScript form and contribution](frontend/src/report.ts), [wire mapping](frontend/src/draftSerialization.ts), [location logic](frontend/src/templateText.ts). The report owns the collection; a contribution's content owner is the report or a particular specimen. Current storage is the active draft and its saved backend session copy. Structural validation is stateless. All rows are absent from C. Recommend preserving the full confirmed response for future editable draft restoration. Collection defaults empty, fields required once an entry exists unless noted.

| Meaning | Python | TypeScript | Wire | Type | Origin and validation |
| --- | --- | --- | --- | --- | --- |
| Contribution identity | id | id | id | UUID | Generated at commit, stable on update, unique in draft. |
| Report link | report_id | reportId | report_id | UUID | Must match active report. |
| Definition ID | template_id | templateId | template_id | string | Selected definition, lower-case element-ID syntax. |
| Exact definition version | template_version | templateVersion | template_version | string | Loaded definition, nonblank recorded label. |
| Section | section | section | section | enum | Derived from editor section, validated against owner. |
| Owner | owner, scope | owner, scope | owner.scope | report/specimen | Derived from section, required discriminator. |
| Owner specimen | owner.specimen_id | owner.specimenId | owner.specimen_id | UUID | Required for specimen owner, live specimen in selected case. Absent for report scope. |
| Historical context | context | context | context | object | Captured on first commit, preserved on updates. |
| Original specimen | context.specimen_id | context.specimenId | context.specimen_id | UUID | Must match live specimen for specimen-owned forms. For report-owned forms it can be historical. |
| Original display label | context.specimen_identifier | context.specimenIdentifier | context.specimen_identifier | string | Raw business label at authoring time. |
| Original catalog entry | context.catalog_name | context.catalogName | context.catalog_name | string | Nonblank recorded label. |
| Original legacy type | context.specimen_type | context.specimenType | context.specimen_type | string/null | Required property, nullable, captured from specimen. |
| Original legacy site | context.anatomical_source | context.anatomicalSource | context.anatomical_source | string/null | Same as original legacy type. |
| Optional elements | optional | optional | optional | string[] | Confirmed selections, empty array allowed. |
| Raw inputs | inputs | inputs | inputs | map to string, string[] or DraftChoice | Confirmed form values, strict shapes and no dependency on installed definition. |
| Choice selections | DraftChoice.choices | ChoiceInput.choices | inputs[element].choices | (string or null)[] | Raw choices; null can stand for selected Other control. |
| Other specification | DraftChoice.other | ChoiceInput.other | inputs[element].other | string | Raw user input. |
| Output mode | mode | mode | mode | narrative/synoptic | Chosen or definition default, retained. |
| Generated output | generated_text | generatedText | generated_text | string | Deterministic engine output at confirmation. |
| Inserted text | inserted_text | insertedText | inserted_text | string | Confirmed preview text, can include manual changes. |
| Location | location, kind | location, kind | location.kind | intact/changed/deleted | Derived from insertion or conservative tracking. |
| Offsets | start, end | start, end | location.start, location.end | UTF-16 integers | Intact only, exact text, nonempty, safe integer, bounded and non-overlapping in owner/section. |

### Template definitions, requests and temporary state

Source [template schema](pathodesk/templates.py), [HTTP requests](pathodesk/api.py), [dialog](frontend/src/TemplateDialog.tsx), [editor](frontend/src/App.tsx), [preview](frontend/src/ReportPreview.tsx). Template definition fields belong to the author-maintained library; they live in local JSON and the process cache, and are absent from D and C except for captured references and raw values. Preserve versioned definitions in future library management. TypeScript names mirror displayed wire properties where used. Python-only definition properties are marked with a dash.

| Structure | Python and wire properties | TypeScript properties | Type, purpose, required/default and validation |
| --- | --- | --- | --- |
| Template identity and UI | id, version, label, section, source, clinical_review_status, licensing, default_mode | id, version, label, section, —, clinical_review_status, —, default_mode | Required ID and labels, known section. Mode defaults narrative. |
| Applicability | applicability, specimen_types, anatomical_sources, specimen_names | same | Required applicability object; at least one legacy type; optional source and catalog lists default empty. |
| Catalog item | name, specimen_type, anatomical_source | same | Required name; nullable type and source. Derived catalog entries are shared by definitions. |
| Element identity and control | elements, id, label, kind, category, group, source, guidance, required, when, choices, allow_other, unit, minimum, maximum, range_separator | same except source and range_separator | Nonempty element list with unique IDs. Required ID, label and supported kind. Optional descriptive strings, dependency and numeric bounds default null. Choices default empty, required and allow_other default false, range_separator defaults to to. Model checks allowed combinations. |
| Dependency | field, equals | field, equals | References an earlier element with a supported value; exact match. |
| Narrative program | narrative, pattern, when, when_all, ensure_terminal_punctuation | — | Ordered fallback groups with patterns referencing defined fields; optional conditions. |
| Narrative formatting | placeholder formats: default, Words, span; conditional field and equals | — | Formats and conditions are library-authored. Punctuation flag defaults to false. |
| Template request | template_version, template_specimen_name, section, specimen_type, anatomical_source, mode, selections | JSON body in dialog | Version and section required. Nullable context fields follow pair/name rules. Mode optional, selections default empty and must satisfy the definition. Request values transient. |
| Draft creation request and response | CreateReport.patient_id, request_id, accession_number, specimen_identifier; StoredReport.draft, revision, created_at, modified_at | NewReport form and StoredReport | The request requires an existing patient and two starting labels. The backend allocates case, report and initial specimen IDs. |
| API result envelopes | valid, report, text | response shapes at callers | Transient validation, generation or rendering responses. No separate clinical persistence. |
| Reading preference | — | readingSize | comfortable default, compact/comfortable/large/extra-large. Browser localStorage key pathodesk.report-reading-size. Store as a preference if desired, separate from clinical records. |
| Workflow state | — | selectedId, dirty, modal, target, removal, createRequest, busy, error, catalog | React session state, derived or user-driven. One temporary undo snapshot; recommend keeping transient. |
| Template dialog session | — | choice, template, optional, inputs, mode, preview/edit state and pending placement | Temporary form state until confirmed. Persistent-ready fields are listed under confirmed contributions. |
| Preview | — | result, source, report, error, generated | Transient async validation result associated with the submitted draft and derived presentation date. Print/PDF is a browser export. |

## 13. Existing entity relationships and invariants

| Relationship | Enforced current contract | Boundary for future design |
| --- | --- | --- |
| Patient → identifiers | Ordered repeatable namespace/value pairs; C requires a unique pair per patient and at least one entry. Draft permits blanks and an empty collection. | Namespace governance, cross-patient uniqueness, record lookup and designated identifier policy. |
| Patient → cases → specimens | Clinical patient can contain multiple cases. Accession is unique within the patient. Specimen display labels are unique within the clinical case. Specimen UUIDs cannot be reused across the patient's cases. | Working draft is a one-case projection. Global accession policy and persisted sibling order are open. |
| Report → case | Explicit report UUID and case selector. The selected case must belong to the patient. | Reports per case, draft versus issued records and external references are future decisions. |
| Report → specimen findings | Zero or one findings entry per selected specimen; UUID join and case membership validated. | How findings follow report identity across versions remains open. |
| Report → contributions | Contributions must name the owning report and use distinct UUIDs within it. Report-owned forms target shared sections. | Draft persistence should preserve forms and text in one transaction. |
| Specimen → contributions | Specimen owner must exist in the draft and own the contribution section. Its UUID also matches the original context UUID. | Future legal deletion and report-version rules need an explicit data retention model. |
| Contribution → historical context | Original labels and metadata are retained independently. A report-owned response can name an intentionally removed specimen. | Provenance can outlive a live specimen row. Avoid cascades that erase shared report history. |
| Contribution → template | Stores exact definition ID/version. One contribution per section/original specimen/template slot, with disjoint ranges per owner and section. | Version lineage, immutable version content and retirement/replacement need design. |

The clinical and draft models enforce distinct patient, case, specimen and report UUIDs within their validation scope. The server has no global identity registry. The current contracts enforce aggregate ownership and selected-case boundaries. The conceptual ERD defines durable cardinalities, with multi-user constraints and physical enforcement still to be designed.

## 14. Persistence and state boundaries

| Information | Current location and lifetime |
| --- | --- |
| Registered patients, linked case and specimen identities and working reports | Backend PatientSession holds canonical patients and report aggregates. React holds one active working copy. StoredReport provides report timestamps and an independent revision. |
| Confirmed template contributions, unresolved review and optional expansion | Active draft and saved StoredReport.draft. Stateless validation alone never saves. |
| Clinical snapshot, response and preview | Per-request API data and the active preview state. Preview closes or becomes stale when its originating draft changes. |
| Template definitions | Local JSON loaded into the backend process. Definitions persist as files and reload on backend restart; no historical version archive exists. |
| Reader preference | Browser localStorage on the application origin. Survives refresh, browser closure and backend restart unless browser storage is cleared or unavailable. |
| Removal undo, selection, dirty status, unconfirmed form and modal state | React session only. Removal undo expires on the next draft edit. Cancellation discards unconfirmed selections. |
| Generated output and PDFs | Generation returns transient text; confirmed text lives in the draft. A saved PDF or printed copy exists outside the app if the user exports it. No export registry exists. |

Refreshing or closing the page loses unsaved browser changes. Saved reports are searchable through their patient records until the backend process restarts. Visiting a patient or search view preserves the active work. Switching to another report warns before discarding unsaved changes. Backend restart removes all registered patients and stored reports. A stale browser copy cannot be saved into the new session.

## 15. Representative synthetic working draft

This fixture exercises the standalone lossless legacy wire format. Registry-backed sessions add a laboratory identifier to the same patient projection and carry report revision metadata in the surrounding StoredReport envelope.

Exact fixture from [tests/fixtures/report_draft.json](tests/fixtures/report_draft.json). It includes three live specimens, multiple identifiers, raw Unicode and multiline text, exact versions, unverified definition availability, manual text edits, all three range states and a report-owned historical context for removed Specimen D. Both runtime models and the browser round-trip were exercised.

**Source** [`tests/fixtures/report_draft.json`](tests/fixtures/report_draft.json#L1)

```json
{
  "id": "00000000-0000-0000-0000-000000000065",
  "patient": {
    "id": "00000000-0000-0000-0000-000000000066",
    "identifiers": [
      {
        "system": "urn:synthetic:referrer",
        "value": "000034"
      },
      {
        "system": "https://pathodesk.example/mrn",
        "value": "000012"
      }
    ],
    "given_names": "Élodie Anne-Marie",
    "family_name": "de l’Étoile 山田",
    "birth_date": "1980-05-12",
    "administrative_gender": "unknown"
  },
  "case": {
    "id": "00000000-0000-0000-0000-000000000067",
    "accession_number": "SYN-WP2-001",
    "requesting_service": "Gastroenterology",
    "requesting_physician": "Dr. Synthetic Referrer",
    "date_received": "2026-01-18",
    "specimens": [
      {
        "id": "00000000-0000-0000-0000-000000000068",
        "identifier": "A",
        "specimen_name": "Gastric antrum biopsy",
        "collection_date": "2026-01-15",
        "fixative_preservation": "10% neutral buffered formalin",
        "template_specimen_name": "Gastric antrum biopsy",
        "specimen_type": "Endoscopic biopsy",
        "anatomical_source": "Gastric antrum",
        "sections": {
          "gross_description": "  🧪 Synthetic preface.\n\nTwo tissue fragments, as recorded.\n ",
          "microscopic_description": "  α positive ≥ 2+\n\n  • 10 µm\n\t",
          "immunohistochemistry": "Synthetic IHC observation.",
          "special_stains": "Synthetic stain observation.",
          "molecular_studies": "Synthetic molecular observation."
        },
        "expanded_findings": [
          "immunohistochemistry",
          "special_stains"
        ],
        "findings_review_required": true
      },
      {
        "id": "00000000-0000-0000-0000-000000000069",
        "identifier": "B-02",
        "specimen_name": "Synthetic custom specimen",
        "collection_date": null,
        "fixative_preservation": "Fresh / unfixed",
        "template_specimen_name": null,
        "specimen_type": null,
        "anatomical_source": null,
        "sections": {
          "gross_description": " \t\n",
          "microscopic_description": "",
          "immunohistochemistry": "",
          "special_stains": "",
          "molecular_studies": ""
        },
        "expanded_findings": [
          "molecular_studies"
        ],
        "findings_review_required": false
      },
      {
        "id": "00000000-0000-0000-0000-00000000006a",
        "identifier": "C",
        "specimen_name": "Synthetic tissue specimen",
        "collection_date": "2026-01-17",
        "fixative_preservation": "Synthetic transport medium",
        "template_specimen_name": null,
        "specimen_type": null,
        "anatomical_source": null,
        "sections": {
          "gross_description": "",
          "microscopic_description": "Synthetic microscopy C.",
          "immunohistochemistry": "",
          "special_stains": "",
          "molecular_studies": ""
        },
        "expanded_findings": [],
        "findings_review_required": false
      }
    ]
  },
  "reporting_pathologist": "Dr. Example",
  "pathologist_title": "Synthetic consultant",
  "report_date": "2026-01-19",
  "signature": null,
  "finalized_at": null,
  "sections": {
    "diagnosis": "Specimen A — Gastric antrum biopsy\nSynthetic diagnosis\n\nSpecimen B-02 — Synthetic custom specimen\nSynthetic diagnosis B",
    "clinical_information": "Case-wide synthetic context.",
    "comments": "Synthetic case comments.\n"
  },
  "template_contributions": [
    {
      "id": "00000000-0000-0000-0000-0000000000c9",
      "report_id": "00000000-0000-0000-0000-000000000065",
      "template_id": "g085_general_mucosal_biopsy_gross",
      "template_version": "0.2.1",
      "section": "gross_description",
      "owner": {
        "scope": "specimen",
        "specimen_id": "00000000-0000-0000-0000-000000000068"
      },
      "context": {
        "specimen_id": "00000000-0000-0000-0000-000000000068",
        "specimen_identifier": "A",
        "catalog_name": "Gastric antrum biopsy",
        "specimen_type": "Endoscopic biopsy",
        "anatomical_source": "Gastric antrum"
      },
      "optional": [],
      "inputs": {
        "tissue_status": {
          "choices": [
            "Tissue identified"
          ],
          "other": ""
        },
        "count_basis": {
          "choices": [
            "Exact"
          ],
          "other": ""
        },
        "fragment_count": "2"
      },
      "mode": "narrative",
      "generated_text": "Two tissue fragments.",
      "inserted_text": "Two tissue fragments, as recorded.",
      "location": {
        "kind": "intact",
        "start": 25,
        "end": 59
      }
    },
    {
      "id": "00000000-0000-0000-0000-0000000000ca",
      "report_id": "00000000-0000-0000-0000-000000000065",
      "template_id": "synthetic_gross_review",
      "template_version": "synthetic-1",
      "section": "gross_description",
      "owner": {
        "scope": "specimen",
        "specimen_id": "00000000-0000-0000-0000-000000000068"
      },
      "context": {
        "specimen_id": "00000000-0000-0000-0000-000000000068",
        "specimen_identifier": "A",
        "catalog_name": "Gastric antrum biopsy",
        "specimen_type": "Endoscopic biopsy",
        "anatomical_source": "Gastric antrum"
      },
      "optional": [
        "measurement"
      ],
      "inputs": {
        "measurement": [
          "1.20",
          "3.40"
        ]
      },
      "mode": "synoptic",
      "generated_text": "Synthetic measurement: 1.20 to 3.40 mm.",
      "inserted_text": "Synthetic text previously edited.",
      "location": {
        "kind": "changed"
      }
    },
    {
      "id": "00000000-0000-0000-0000-0000000000cb",
      "report_id": "00000000-0000-0000-0000-000000000065",
      "template_id": "synthetic_clinical_context",
      "template_version": "synthetic-1",
      "section": "clinical_information",
      "owner": {
        "scope": "report"
      },
      "context": {
        "specimen_id": "00000000-0000-0000-0000-000000000069",
        "specimen_identifier": "B-02",
        "catalog_name": "Duodenal biopsy",
        "specimen_type": null,
        "anatomical_source": null
      },
      "optional": [
        "observation"
      ],
      "inputs": {
        "observation": {
          "choices": [
            null
          ],
          "other": "  Synthetic custom value  "
        }
      },
      "mode": "narrative",
      "generated_text": "Case-wide synthetic context.",
      "inserted_text": "Case-wide synthetic context.",
      "location": {
        "kind": "intact",
        "start": 0,
        "end": 28
      }
    },
    {
      "id": "00000000-0000-0000-0000-0000000000cc",
      "report_id": "00000000-0000-0000-0000-000000000065",
      "template_id": "synthetic_removed_gross",
      "template_version": "synthetic-1",
      "section": "gross_description",
      "owner": {
        "scope": "specimen",
        "specimen_id": "00000000-0000-0000-0000-000000000069"
      },
      "context": {
        "specimen_id": "00000000-0000-0000-0000-000000000069",
        "specimen_identifier": "B-02",
        "catalog_name": "Duodenal biopsy",
        "specimen_type": null,
        "anatomical_source": null
      },
      "optional": [],
      "inputs": {},
      "mode": "synoptic",
      "generated_text": "Removed synthetic content.",
      "inserted_text": "Removed synthetic content.",
      "location": {
        "kind": "deleted"
      }
    },
    {
      "id": "00000000-0000-0000-0000-0000000000cf",
      "report_id": "00000000-0000-0000-0000-000000000065",
      "template_id": "synthetic_historical_comment",
      "template_version": "synthetic-1",
      "section": "comments",
      "owner": {
        "scope": "report"
      },
      "context": {
        "specimen_id": "00000000-0000-0000-0000-00000000006b",
        "specimen_identifier": "D (removed)",
        "catalog_name": "Duodenal biopsy",
        "specimen_type": null,
        "anatomical_source": null
      },
      "optional": [
        "observation"
      ],
      "inputs": {
        "observation": "Synthetic original comment."
      },
      "mode": "narrative",
      "generated_text": "Synthetic original comment.",
      "inserted_text": "Synthetic original comment.",
      "location": {
        "kind": "changed"
      }
    }
  ],
  "diagnosis_review_required": false,
  "is_example": false
}
```

## 16. Representative validated clinical report

Derived by running the current TypeScript `restoreDraft` and `reportSnapshot`, then passing that projection through the current Python `PathologyReport` and validation handler. It includes all patient identifiers and only the selected case, preserves nonblank narrative and emits null for blank content. Contribution forms, ranges, draft review flags, editor activation, dirty state and undo do not belong to this projection.

**Sources** [frontend/src/report.ts](frontend/src/report.ts), [frontend/src/draftSerialization.ts](frontend/src/draftSerialization.ts), [pathodesk/api.py](pathodesk/api.py)

```json
{
  "id": "00000000-0000-0000-0000-000000000065",
  "patient": {
    "id": "00000000-0000-0000-0000-000000000066",
    "identifiers": [
      {
        "system": "urn:synthetic:referrer",
        "value": "000034"
      },
      {
        "system": "https://pathodesk.example/mrn",
        "value": "000012"
      }
    ],
    "given_names": "Élodie Anne-Marie",
    "family_name": "de l’Étoile 山田",
    "birth_date": "1980-05-12",
    "administrative_gender": "unknown",
    "cases": [
      {
        "id": "00000000-0000-0000-0000-000000000067",
        "accession_number": "SYN-WP2-001",
        "requesting_service": "Gastroenterology",
        "requesting_physician": "Dr. Synthetic Referrer",
        "date_received": "2026-01-18",
        "specimens": [
          {
            "id": "00000000-0000-0000-0000-000000000068",
            "identifier": "A",
            "collection_date": "2026-01-15",
            "specimen_name": "Gastric antrum biopsy",
            "template_specimen_name": "Gastric antrum biopsy",
            "specimen_type": "Endoscopic biopsy",
            "anatomical_source": "Gastric antrum",
            "fixative_preservation": "10% neutral buffered formalin"
          },
          {
            "id": "00000000-0000-0000-0000-000000000069",
            "identifier": "B-02",
            "collection_date": null,
            "specimen_name": "Synthetic custom specimen",
            "template_specimen_name": null,
            "specimen_type": null,
            "anatomical_source": null,
            "fixative_preservation": "Fresh / unfixed"
          },
          {
            "id": "00000000-0000-0000-0000-00000000006a",
            "identifier": "C",
            "collection_date": "2026-01-17",
            "specimen_name": "Synthetic tissue specimen",
            "template_specimen_name": null,
            "specimen_type": null,
            "anatomical_source": null,
            "fixative_preservation": "Synthetic transport medium"
          }
        ]
      }
    ]
  },
  "case_id": "00000000-0000-0000-0000-000000000067",
  "reporting_pathologist": "Dr. Example",
  "pathologist_title": "Synthetic consultant",
  "report_date": "2026-01-19",
  "diagnosis": "Specimen A — Gastric antrum biopsy\nSynthetic diagnosis\n\nSpecimen B-02 — Synthetic custom specimen\nSynthetic diagnosis B",
  "clinical_information": "Case-wide synthetic context.",
  "specimen_findings": [
    {
      "specimen_id": "00000000-0000-0000-0000-000000000068",
      "gross_description": "  🧪 Synthetic preface.\n\nTwo tissue fragments, as recorded.\n ",
      "microscopic_description": "  α positive ≥ 2+\n\n  • 10 µm\n\t",
      "immunohistochemistry": "Synthetic IHC observation.",
      "special_stains": "Synthetic stain observation.",
      "molecular_studies": "Synthetic molecular observation."
    },
    {
      "specimen_id": "00000000-0000-0000-0000-000000000069",
      "gross_description": null,
      "microscopic_description": null,
      "immunohistochemistry": null,
      "special_stains": null,
      "molecular_studies": null
    },
    {
      "specimen_id": "00000000-0000-0000-0000-00000000006a",
      "gross_description": null,
      "microscopic_description": "Synthetic microscopy C.",
      "immunohistochemistry": null,
      "special_stains": null,
      "molecular_studies": null
    }
  ],
  "comments": "Synthetic case comments.\n",
  "signature": null,
  "finalized_at": null
}
```

## 17. Data integrity rules and verification

Diagnosis, Clinical information and Comments share report ownership. Gross description, Microscopic description, IHC, Special stains and Molecular studies are specimen-owned. Template applicability remains specimen-aware. A shared Diagnosis contribution keeps its original specimen UUID, saved form, template version and range. Its range shares the same overlap domain as all other Diagnosis contributions.

Clinical and draft validators convert legacy per-specimen diagnoses on ingress. Existing shared narrative stays first. Nonblank specimen text is appended verbatim in specimen order under the original label and available name or type and site. Duplicate or blank draft labels receive an original position qualifier. Report-level legacy diagnostic summaries keep their existing Comments migration. For specimen-owned Diagnosis forms, the draft validator changes ownership and adds the original text's UTF-16 position to exact local ranges. Unverified positions are marked changed. Other saved form data stays intact. The browser restores the canonical response from the draft API.

Specimen reset and removal preserve shared Diagnosis and report-owned templates. Removal with nonblank shared Diagnosis, meaningful identification changes and reset that clears supporting content can mark Diagnosis for review. The indication survives save and undo and never becomes clinical text. Date received stays associated with the case. Specimen-level receipt dates and structured or multi-section diagnostic generation remain possible future extensions.

Future report lifecycle design distinguishes editable drafts, finalized reports, amendments in progress and amended finalized reports. Finalized content remains recoverable through repeated amendments. Completion, signing and release rules, including unresolved review handling, remain deferred.


| Work package | Verified contract and evidence |
| --- | --- |
| 1. Clinical data | Fixed a cross-kind UUID collision accepted by clinical validation and rejected by the draft. The models and new API regression enforce independent IDs. Existing engine and API tests verify separate compound names, normalization of all eight narrative fields, unspecified versus unknown administrative sex and compatible legacy name handling without splitting combined names. |
| 2. Draft architecture | The three-specimen fixture round-trips through browser serialization, stateless validation and restoration with the full draft equal. Names, all identifiers, order, owner references and ranges are preserved. An incomplete zero-specimen draft with exact raw comments restores while the clinical endpoint returns 422. Ordinary text edits shift valid UTF-16 ranges, and the edited draft passes a second structural round-trip. |
| 3. Ownership and versions | Browser and backend tests cover stable contribution IDs, separate original contexts, owner-scoped forms, duplicate rejection and restoring responses without their definitions. Version mismatch and unavailability block regeneration. |
| 4. Specimen operations | Browser tests cover ordinary corrections, explicit identity confirmation and cancellation, retained findings, review acknowledgment, optional sections, scoped reset/removal, no renumbering, surviving shared forms and invalidation of stale undo. |
| 5. Rendering and validation | Backend tests exercise confirmed and legacy applicability, section/version failures and UTF-16 range integrity. Browser tests cover protected overlapping ranges, parity of clinical data, delayed validation after replacement, unsigned output and A4 printing. Clinical projection and preview leave raw editor state untouched. |

The audit followed creation, ordinary editing, normalization, transport, validation, reconstruction, preview/print and destructive draft operations. Application identity allocation is limited to creation and successful contribution insertion. Invalid associations and ambiguous range changes fail closed. Report ranges are only authoritative for intact contributions, and compatibility checks never interpret the content of edited prose. A validated clinical representation, reviewed findings and genuine authorization are distinct concepts. Unresolved specimen review must be evaluated by the future authorization workflow.

## 18. Remaining issue register

Severity indicates current integrity impact. Category A would block conceptual design. Category B belongs to database development, C to later features, and D to technical improvements. No unresolved confirmed Category A issue was found. The cross-entity UUID defect was reproduced and corrected in this package, with endpoint tests.

| ID | Classification / severity | Finding and evidence | Source | Status / phase | Decision before schema design? |
| --- | --- | --- | --- | --- | --- |
| B-01 | B / high | Namespace policy, laboratory-wide accession uniqueness, durable numbering and production matching require durable scope. The session verifies existing patient references and offers a demographic duplicate warning without enforcing demographic uniqueness. | [models.py](pathodesk/models.py), [patients.py](pathodesk/patients.py), [roadmap](docs/roadmap.md) | Confirmed prototype limits. Decide during conceptual/database design. | Decide business scopes before schema commitment. |
| B-02 | B / high | The session uses separate revisions and one case per working report. The conceptual ERD approves report cardinality, ownership and the completion snapshot boundary. | [drafts.py](pathodesk/drafts.py), [patients.py](pathodesk/patients.py), [report.ts](frontend/src/report.ts) | Confirmed scope boundary. Database development. | Design physical enforcement and snapshot representation, transactional saves, timestamps, concurrency and ordering. |
| B-03 | B / high | Historical context can outlive a specimen. Define durable references without cascading away shared forms. Durable deletion, retention, restoration and removal semantics need legal/clinical policy before implementation. | [drafts.py](pathodesk/drafts.py), [report.ts](frontend/src/report.ts#L157), [requirements](docs/requirements.md) | Confirmed contract and deferred policy. Database/retention design. | Decide historical reference semantics during design. |
| B-04 | B / high | Template version strings lack an archive or content pin for same-version edits. Define version retention and reference policy so historical responses remain available. | [api.py](pathodesk/api.py#L80), [TemplateDialog.tsx](frontend/src/TemplateDialog.tsx), [templates.py](pathodesk/templates.py) | Confirmed. Plan during database design and implement with future template management. | Plan durable version references during design. |
| B-05 | B / medium | Legacy specimen type/site and catalog association are separate. Decide durable vocabulary, demographics, cross-specimen diagnoses, partial dates, clinical chronology, languages and locale when requirements are agreed. Existing dates are calendar values; no chronology constraints or new classification have been added. | [models.py](pathodesk/models.py), [roadmap](docs/roadmap.md) | Confirmed open decisions; effects depend on future requirements. | Identify extensibility needs during design. |
| C-01 | C / high | No authentication, verified authorization, role-based access, issued versions, amendments, lifecycle or audit. Future release must evaluate unresolved specimen reviews. Recorded signature data is unverified. | [reporting.py](pathodesk/reporting.py), [ReportPreview.tsx](frontend/src/ReportPreview.tsx), [requirements](docs/requirements.md) | Confirmed scope boundary. Lifecycle and users phase. | Preserve lifecycle extensibility. |
| C-02 | C / medium | A historical incompatible contribution can occupy the same template/section/original specimen slot. The current editor preserves it and blocks unsafe updates. Authoring, publication, retirement, replacement and migration are future workflows. | [drafts.py](pathodesk/drafts.py), [report.ts](frontend/src/report.ts#L321), [TemplateDialog.tsx](frontend/src/TemplateDialog.tsx) | Confirmed. Template lifecycle phase. | Record the present slot rule; defer workflow decision. |
| C-03 | C / medium | Laboratory configuration, patient management, FHIR exchange, production deployment and institutional security remain future work. The prototype institution and catalog are local. | [roadmap](docs/roadmap.md), [ReportPreview.tsx](frontend/src/ReportPreview.tsx), [vite.config.ts](frontend/vite.config.ts) | Confirmed scope boundary. Relevant later milestones. | Capture extensibility constraints only. |
| D-01 | D / medium | Full test reproduction requires the Git-excluded G085 library and local narrative test files. The browser suite verifies 52 templates and dependencies are installed locally. A clean checkout alone lacks the private datasets. | [.gitignore](.gitignore), [catalog.spec.ts](frontend/tests/catalog.spec.ts), [templates.py](pathodesk/templates.py) | Confirmed by Git path inventory and local test run. Developer tooling and rights review. | No. |
| D-02 | D / low | Template catalog, display and renderer contracts share manually aligned shapes. A shared generated client, independent catalog and further semantic parity tests may help if the app grows. | [api.py](pathodesk/api.py), [report.ts](frontend/src/report.ts), [reporting.py](pathodesk/reporting.py), [ReportPreview.tsx](frontend/src/ReportPreview.tsx) | Suspected maintenance cost. Consider only with growth. | No. |
| D-03 | D / low | Frontend restore expects a server-validated DTO; client-side checks cover only selected malformed fields. Direct callers must run structural API validation first. | [draftSerialization.ts](frontend/src/draftSerialization.ts#L85), [api.py](pathodesk/api.py#L167) | Confirmed interface precondition. Consider runtime client schemas when a real import/restore path is approved. | No. |

## 19. Regression testing

Report-wide Diagnosis refactor baseline: 65 Python and 98 Playwright tests, with the production build passing. Final verification: 68 Python, 100 Playwright and 10 local narrative tests passed. TypeScript, Vite and Git whitespace checks passed. The installed catalog had no Diagnosis definitions, so the browser Diagnosis test adapted an existing definition through test-only interception. The earlier patient-centered and Work Package 6 results below remain historical.

Patient-centered package verification used the commands below. The baseline was 61 Python and 96 Playwright tests, with the production build passing. The final implementation passed 65 Python, 98 Playwright and 10 local narrative tests plus the TypeScript/Vite build. The typography regression now reopens the same saved report after reload to compare the same registered identity. The following table preserves the preceding Work Package 6 results.


Commands run from the project root in PowerShell, both before edits and after the implementation/fixture updates.

```powershell
& .\.local-python\tools\python.exe -m unittest discover -s tests -q
$env:PATHODESK_PYTHON = (Resolve-Path '.\.local-python\tools\python.exe').Path
npm.cmd --prefix frontend test -- --workers=3
& .\.local-python\tools\python.exe -m unittest discover -s references -q
npm.cmd --prefix frontend run build
git -c core.safecrlf=false diff --check
```

| Check | Baseline | Final |
| --- | --- | --- |
| Python backend | 60 passed | 61 passed |
| Playwright | 95 passed | 96 passed |
| Local narrative | 10 passed | 10 passed |
| TypeScript and Vite production build | Passed | Passed |
| Git whitespace check | Passed | Passed |

Node emitted the existing informational NO_COLOR/FORCE_COLOR warning during browser runs. Scenario coverage is limited to the local Chromium configuration and synthetic data. The local definitions and narrative tests are excluded from Git. No tests were skipped or unavailable in this workspace. No database or production deployment verification applies.

New coverage rejects all three pairwise cross-kind UUID collisions at both clinical report endpoints and exercises incomplete frontend → backend → frontend restoration. The complete draft round-trip also checks full restored equality and validates the ordinary text edit that shifts offsets. Existing report-document tests cover the actual A4/PDF workflow. The fixture and canonical clinical example above are revalidated from the regenerated document, and every source excerpt is compared with its current file or exact source slice.

## 20. Database design readiness assessment

**READY FOR CONCEPTUAL DATABASE DESIGN WITH DOCUMENTED NON-BLOCKING LIMITATIONS**

The current contracts are sufficiently stable for conceptual design. No unresolved confirmed pre-database blocker was found after aligning cross-entity UUID validation. The future persistent design needs patients, all identifiers, selected-case records, specimen order and metadata, report identity and scoped raw findings, confirmed template responses and provenance, and unresolved specimen review state. Unconfirmed form inputs, current selection, undo, validation cache and print UI state should remain temporary unless a later requirement changes their purpose.

The prototype establishes independent patients, one report per case in the current workflow and revision-checked temporary drafts. The conceptual ERD records approved cardinalities, clinical ownership and snapshot boundaries. Logical and later design work covers durable numbering, identity matching, transactions, editing leases, historical representation, retention and authorization. Technology, final schema, keys, indexes and migrations remain open.
