# Proposed implementation roadmap

Each milestone delivers a locally testable increment using synthetic records. Milestones 1 through 4 cover the report engine, reusable templates, educational template expansion, and the local graphical editor. Approve subsequent milestones before implementation.

| Milestone | Scope | Acceptance check |
| --- | --- | --- |
| 1. Basic pathology report engine | Model patients, identifiers, cases, specimens, and reports with Python and Pydantic. Render a plain-text report in the terminal using synthetic data. | A patient has multiple cases, a report can include multiple specimens, and tests verify identity, validation, and readable output with specimen findings in the right place. |
| 2. Specimen-specific template engine | Validate reusable JSON definitions and generate narrative and synoptic text. Include one original educational endoscopic biopsy gross description template. | Tests cover selection validation, conditional fields, measurement formatting, singular and plural, multiple choices, and omission of absent optional content. |
| 3. Template expansion and terminal demonstration | Add gastric, colorectal, and breast educational templates, measurement ranges, and grouped prompts. Preview, edit, and apply draft section text in the terminal. | Both output modes work with the same engine for every template. Tests distinguish omitted, absent, and unassessable findings and verify that explicit replacement preserves other specimen content. |
| 4. Local graphical report editor | Add React, TypeScript, Vite, and a stateless FastAPI adapter. Create and edit one in-memory report with multiple specimens, generate previews, and reopen confirmed template forms to update their contributions. | Switching specimens preserves their content. Preview and form edits remain provisional until confirmed. Manual edits to a contribution require explicit placement if its range becomes ambiguous. |
| 5. Local records and saved drafts | Add persistence once the database choice is approved. Store draft report text by case and specimen as agreed. | Create and retrieve records, save and reopen a draft after restart, and preserve the association between each specimen and its findings. |
| 6. Identity, access, and report lifecycle | Add authentication and backend authorization, versioned finalization and amendment, authorized read and export, protected audit events, and deletion request workflows. Deliver these as separate increments in that order, with audit coverage added alongside each action. | Access follows role and record permissions. Finalizing records the signer and preserves a version. A signed amendment keeps the prior version and captures its reason. Authorized actions are auditable. |
| 7. Interoperability and deployment | Validate FHIR mapping against the chosen MII profile. Address deployment separately with encrypted connections, protected storage and auditing, backup restoration, and hospital-network and secure remote deployment procedures. | Synthetic reports pass the agreed profile validation. An authorized deployment exercise verifies access controls, report integrity, and backup restoration. |

## Architecture and tooling

- The first milestone uses Pydantic to validate the Python domain model independently of HTTP, storage, and the UI. Tests use Python's built-in unittest runner.
- Represent patient identifiers as a collection separate from the internal ID. Start with a proposed local identifier subset using a namespace URI (`system`) and a string (`value`). This keeps a path open to FHIR identifiers while leaving full resource mapping to the interoperability milestone. [HL7 R4 Identifier](https://hl7.org/fhir/R4/datatypes.html#Identifier)
- The template engine uses Pydantic to validate definitions and produces plain strings independently of report records. FastAPI exposes the Python services to the local graphical editor. PostgreSQL is the proposed durable store. SQLAlchemy would handle database access and Alembic would track schema changes if approved. Consider Docker when reproducible service setup or deployment justifies it.
- Versioned template management remains future work. Earlier report text must remain intact when a template changes.
- Keep template validation and rendering independent of React. Persist accepted report text against the relevant case or specimen so its contents remain stable across template updates. Define the signed snapshot before implementing finalization.

## Open decisions

| Resolve by | Decision |
| --- | --- |
| Milestone 5 | Confirm report cardinality per case, persistent identifier assignment and hospital-wide uniqueness, demographics, cross-specimen diagnoses, and partial dates. Review language and locale needs for persistent drafts. |
| Milestone 6 | Define record access and external clinician scope, administrator correction boundaries, allowed signers and signature semantics, export formats, and what patient and specimen fields become part of the signed snapshot. Define retention jurisdiction, deletion outcomes, and audit retention before implementing deletion. |
| Milestone 7 | Confirm the target MII profile and version, exchange workflow, and deployment ownership. |

The specification has no direct contradiction. Two areas need explicit rules. Administrative corrections must respect the integrity of signed content, including any identifying fields included in a signed snapshot. Deletion requests must be reconciled with retention of signed versions and audit events before any permanent removal is implemented.
