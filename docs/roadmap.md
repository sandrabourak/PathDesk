# Proposed implementation roadmap

Each milestone delivers a locally testable increment using synthetic records. Milestone 1 was approved as the basic pathology report engine. Approve subsequent milestones before implementation.

| Milestone | Scope | Acceptance check |
| --- | --- | --- |
| 1. Basic pathology report engine | Model patients, identifiers, cases, specimens, and reports with Python and Pydantic. Render a plain-text report in the terminal using synthetic data. | A patient has multiple cases, a report can include multiple specimens, and tests verify identity, validation, and readable output with specimen findings in the right place. |
| 2. Local records and manual drafts | Add FastAPI and Pydantic for the local API, and a persistence layer once the database choice is approved. Store draft report text by case or specimen as agreed. | Create and retrieve records and save and reopen a draft after restart. Updating one specimen's text leaves the other specimen's text intact. |
| 3. Drafting interface | Add React and TypeScript for case navigation and manual report editing. Display report context and keep specimen selection visible while editing. | A user can open a multi-specimen case, edit both specimens, switch between them, and reopen the saved draft. |
| 4. First reporting template | Add one original educational JSON template for an endoscopic biopsy gross description, a reusable renderer, and a section-level dialog with optional fields and a preview. | The same input always yields the same narrative. Tests cover singular and plural, units, omitted fields, and preservation of existing text until the user applies the preview. |
| 5. Template breadth and management | Add remaining field types, conditions, groups, synoptic output, versioned template management, and another specimen or report section. | A second template works through the same rendering and UI code. Earlier report text stays intact when a template changes. |
| 6. Identity, access, and report lifecycle | Add authentication and backend authorization, versioned finalization and amendment, authorized read and export, protected audit events, and deletion request workflows. Deliver these as separate increments in that order, with audit coverage added alongside each action. | Access follows role and record permissions. Finalizing records the signer and preserves a version. A signed amendment keeps the prior version and captures its reason. Authorized actions are auditable. |
| 7. Interoperability and deployment | Validate FHIR mapping against the chosen MII profile. Address deployment separately with encrypted connections, protected storage and auditing, backup restoration, and hospital-network and secure remote deployment procedures. | Synthetic reports pass the agreed profile validation. An authorized deployment exercise verifies access controls, report integrity, and backup restoration. |

## Architecture and tooling

- The first milestone uses Pydantic to validate the Python domain model independently of HTTP, storage, and the UI. Tests use Python's built-in unittest runner.
- Represent patient identifiers as a collection separate from the internal ID. Start with a proposed local identifier subset using a namespace URI (`system`) and a string (`value`). This keeps a path open to FHIR identifiers while leaving full resource mapping to the interoperability milestone. [HL7 R4 Identifier](https://hl7.org/fhir/R4/datatypes.html#Identifier)
- At milestone 2, FastAPI would expose the local HTTP API and Pydantic would validate input at its boundary. PostgreSQL is the proposed durable store. SQLAlchemy would handle database access and Alembic would track schema changes if approved. Consider Docker when reproducible service setup or deployment justifies it.
- Keep template validation and rendering independent of React. Persist accepted report text against the relevant case or specimen so its contents remain stable across template updates. Define the signed snapshot before implementing finalization.

## Open decisions

| Resolve by | Decision |
| --- | --- |
| Milestone 2 | Confirm whether each case has one logical report with successive versions or can have several distinct reports. Review milestone 1's provisional section placement and demographics rules. Decide how to represent cross-specimen diagnoses and partial dates. Confirm persistent identifier assignment and hospital-wide uniqueness rules. |
| Milestone 3 | Confirm the initial UI and reporting languages, regional date and decimal conventions, and whether the same report may contain multiple languages. |
| Milestone 4 | Choose the first anatomical source and educational source material. Decide which measurements are per fragment or aggregate, what required elements block, and how template matching behaves when no exact template exists. |
| Milestone 6 | Define record access and external clinician scope, administrator correction boundaries, allowed signers and signature semantics, export formats, and what patient and specimen fields become part of the signed snapshot. Define retention jurisdiction, deletion outcomes, and audit retention before implementing deletion. |
| Milestone 7 | Confirm the target MII profile and version, exchange workflow, and deployment ownership. |

The specification has no direct contradiction. Two areas need explicit rules. Administrative corrections must respect the integrity of signed content, including any identifying fields included in a signed snapshot. Deletion requests must be reconciled with retention of signed versions and audit events before any permanent removal is implemented.
