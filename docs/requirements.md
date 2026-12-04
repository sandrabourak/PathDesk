# PathoDesk requirements

This is the authoritative requirements reference. Stable identifiers refer to requirements, independent of heading order. **Implemented** describes current prototype behavior. **Approved** describes a requirement awaiting implementation. **Preferred** describes a design direction pending approval of its implementation. **Deferred** identifies a later phase. **Open** identifies a decision still to be made.

## 1. Project scope and objectives

- **SCOPE-01 · Approved.** PathoDesk supports pathology reporting and patient record management in an independent laboratory that receives specimens from multiple hospitals, clinics and physicians. The laboratory maintains its own patient records and accession numbering. Support multiple referring organizations and identifier namespaces.
- **SCOPE-02 · Implemented.** The local educational prototype supports manual reporting, specimen-specific assistance and unsigned output with synthetic records. All six pre-database work packages are complete. Conceptual database design is the current phase. The fictional institutional letterhead and hospital namespace are prototype defaults.
- **SCOPE-03 · Approved.** Work in small, testable milestones. Explain important architecture decisions and obtain approval before changing established requirements or adding major dependencies.

## 2. Clinical and functional requirements

- **CLIN-01 · Implemented.** The pathologist supplies the diagnosis and all reportable findings. Template output is editable, deterministic and limited to explicitly supplied data. Skipping an element omits it. Explicitly absent, not identified, not assessed, unknown and unassessable findings retain their separate meanings. Recommendations for investigations must never become assertions that they were performed.
- **CLIN-02 · Approved.** Use applicable RCPath Tissue Pathways, ICCR datasets, CAP Cancer Protocols, German reporting guidance and MII pathology reporting guidance as references. Record source, version, clinical review and licensing for each template. Educational prototypes are clinically unvalidated. Respect redistribution restrictions and obtain permission before redistributing proprietary protocols. Flag missing criteria and use labelled free text when appropriate.

## 3. Patient, case and specimen management

- **REC-01 · Implemented.** A patient can have multiple cases and a case can have multiple specimens. Patient, case, specimen and report UUIDs are distinct and independently identifiable. Allocate new identities only at creation and preserve them through editing and reconstruction. Keep business identifiers separate from UUIDs.
- **REC-02 · Implemented.** Keep given names and family name separate, preserving compound and Unicode names. Administrative sex supports female, male, other, unknown and unspecified. Preserve complete calendar dates and distinguish unavailable information from values explicitly entered.
- **REC-03 · Implemented.** Preserve all patient identifiers with explicit issuing namespaces. Store their values as strings, including leading zeros. The editor and A4 report prefer the first identifier in the fictional hospital namespace and otherwise use the first recorded identifier. Editing that entry preserves additional identifiers. The plain-text renderer displays all identifiers.
- **REC-04 · Approved.** Accommodate identifiers from multiple issuing authorities. A hospital MRN, national identifier or insurance identifier is not assumed to be available. The prototype's clinical validation requires at least one valid identifier from any namespace. Mandatory identifier rules, uniqueness scopes, matching and primary display policy remain open.
- **REC-05 · Implemented.** Record case accession and optional requesting physician, requesting service and laboratory receipt date. Suggest requesting services and accept custom entries. Record specimen identifier, editable specimen name, collection date and optional fixative or preservation, type and anatomical source. Preserve specimen ordering and ownership.

## 4. Reporting requirements

- **RPT-01 · Implemented.** Keep Diagnosis first, then Clinical information, Gross description, Microscopic description and Comments. Clinical information and Comments are shared across the report. Diagnosis and descriptions are specimen-specific. Merge legacy history and findings into Clinical information and retain legacy case-wide diagnostic summaries under a labelled heading in Comments, preserving existing text.
- **RPT-02 · Implemented.** Support specimen-specific Immunohistochemistry immediately after Microscopic description, plus separate Special stains and Molecular studies. Omit blank optional sections. Preserve manual editing and specimen-specific content when switching specimens.
- **RPT-03 · Implemented.** Include patient, case and specimen identification, supplied demographics, dates, requesting details, preservation, and reporting pathologist and title when supplied. Render validated data in the A4 preview and browser Print / Save PDF with a configurable fictional institutional letterhead. Show shared sections once and retain specimen order and association. The plain-text and A4 outputs must agree clinically. The prototype preserves paired signature and finalization metadata as unverified, and both outputs identify the report as unsigned.
- **RPT-04 · Implemented.** Preview and print use the canonical backend-validated representation and cannot use stale or failed validation. Clinical validation leaves draft text, template contributions and specimen review metadata intact. Blank narrative becomes null in the clinical projection; nonblank text preserves meaningful spacing, line breaks and Unicode.

## 5. Template requirements

- **TPL-01 · Implemented.** Use reusable JSON definitions separate from patient data and UI components, with shared components where supported. The same engine supports sections and specimen types. Match confirmed catalog specimen name and report section. Legacy API applicability requires a complete type and site pair. Both mechanisms must agree if supplied. Former history and findings templates remain accessible in the combined Clinical information section.
- **TPL-02 · Implemented.** Support single and multiple choices, integers, decimals, ranges, units, dates, free text, Other/specify, categories, groups, required and optional fields, and conditional activation. Validate active values and reject values for inactive elements. The terminal workflow supports specimen selection, input and editable preview. Educational gross biopsy examples may include fragment count, dimensions, colour, consistency and additional findings.
- **TPL-03 · Implemented.** Generate narrative and synoptic label-and-value output from explicit inputs. Use deterministic sentence patterns, related-field combinations, singular/plural forms, measurements and conditional fallbacks. Omit unselected content without empty phrases or punctuation. Use concise labelled findings where a safe sentence pattern is unavailable. Preserve output order and decimal precision.
- **TPL-04 · Implemented.** Version every changed definition. Validation and generation require the exact loaded version, matching section and applicable context. Keep saved responses inspectable when a definition is incompatible or unavailable, and block regeneration in that case. Specimen-owned forms require compatible current context; report-owned forms retain and use their original context even if the source specimen changes or is removed. Preserve report text for manual editing.
- **TPL-05 · Approved.** Retain stable template and contribution identities, exact historical definitions and responses, and original applicability context independently of content ownership. Maintain extensible definition and response structures so ordinary clinical element changes do not require schema changes. Keep clinical text separate from template metadata. **Preferred.** Consider immutable expanded definitions and content fingerprints to detect changed content under a reused version. **Deferred.** Provide diagnosis-based templates and graphical authoring, publication and retirement workflows.

## 6. UI/UX requirements

- **UX-01 · Implemented.** Provide a specimen name field that accepts free text and deduplicated catalog suggestions. Support case-insensitive partial and fuzzy search with closest matches first, keyboard and mouse selection, and explicit confirmation of catalog association. A custom name supports manual editing and preview without unrelated template assignment. Keep specimen names distinct from template display names and allow several templates per specimen and section.
- **UX-02 · Implemented.** Open a section-specific template dialog showing the current specimen name and identifier. Show the identifier alone when the name is blank. Render optional additions and appropriate controls from definitions, with editable generated preview and explicit insert, Replace, Append or Cancel actions. Keep the dialog responsive, with an internally scrolling available list in the narrow layout and stable headers and actions.
- **UX-03 · Implemented.** Provide optional ancillary sections with on-demand expansion and confirm removal when text or saved forms would be lost. Preserve reader size independently of clinical content and print formatting. Apply the repository brand guidelines to UI changes and preserve the approved cell artwork and typography tokens.

## 7. Database and persistence requirements

- **DB-01 · Approved.** Keep canonical patients, cases and specimens independently identifiable relational records with structured relationships. Store completed report versions relationally for retrieval and analytics. Separate report-wide Clinical information and Comments from specimen findings. Each completed specimen findings record has dedicated Diagnosis, Gross description, Microscopic description, Immunohistochemistry, Special stains and Molecular studies fields and retains its report-version and specimen association.
- **DB-02 · Preferred.** Prefer hybrid relational and JSON persistence. Working drafts may use lossless JSON to preserve incomplete clinical fields, confirmed responses, contribution metadata and draft-specific editor state. PostgreSQL is the preferred candidate pending formal technology selection. The final schema and storage representations remain open.
- **DB-03 · Approved.** Preserve specimen ordering, ownership and traceability. Avoid conflicting sources of truth between canonical records and drafts. Use transactional persistence, appropriate referential integrity, schema migrations and backward-compatible draft restoration. Distinguish report versions, template versions, serialized draft formats and database schema migrations. Support patients, cases, specimens, reports and versions, template definitions and versions, users, audit events and deletion requests.
- **DB-04 · Implemented.** The current editor holds one selected-case synthetic draft in memory and warns before discarding unsaved changes. Unconfirmed selections and temporary UI state are transient. Confirmed forms are part of the working draft representation. Clinical persistence is deferred.

## 8. Data integrity requirements

- **INT-01 · Implemented.** Keep frontend editing state, the lossless backend draft contract and canonical clinical reports separate. Validate incomplete draft structure independently from clinical completeness. Preserve raw narrative, identifiers, ordering, optional section expansion and review metadata during draft round-trips. Reject invalid or reused identities and invalid ownership.
- **INT-02 · Implemented.** Commit confirmed template forms and inserted text atomically. Retain contribution UUID, exact version, owner, original applicability, raw values, mode, generated and inserted text and integrity state. Protect intact ranges with exact UTF-16 text checks and reject overlap within the same owner and section. Allow insertion at either boundary and block insertion inside an intact contribution. Updating normally replaces only the previous contribution. Ambiguous or deleted text requires explicit placement, and cancellation preserves the previous confirmed state.
- **INT-03 · Implemented.** Require confirmation at the end of a clinically meaningful specimen identity or applicability change when findings or specimen-owned forms exist. Preserve findings for review when confirmed, and restore the prior identity and association when cancelled. Ordinary metadata and reliably equivalent name corrections preserve UUIDs, content and applicability. Unresolved review is specimen-owned and draft-only. Acknowledgment neither authorizes a report nor restores template compatibility.
- **INT-04 · Implemented.** Confirm reset and removal. Reset clears only the selected specimen's findings, optional expansion, review state and owned forms while retaining its metadata. Removal preserves remaining ordering and identifiers, shared report text and report-owned forms. One-step removal undo restores the prior state and expires on the next draft edit. Optional section removal is restricted to that section and its owned forms.

## 9. Report lifecycle and versioning

- **LIFE-01 · Approved.** Create a clinical report version when a pathologist marks a report as done. Ordinary draft edits and saves stay within draft history. Preserve completed versions, preserve earlier versions on amendment, and retain intervening history when restoring earlier content.
- **LIFE-02 · Approved.** Record who created, modified, completed or amended a report and the exact server-generated timestamp. History records the affected record and field, operation type and previous and new values where appropriate. Audit reading, export, creation, modification, signing, amendment and deletion. Design retention and deletion together.
- **LIFE-03 · Deferred.** Define formal completion, authorization and release workflows, including verified signing, immutable issued versions and amendments with a documented reason and signature. Future authorization must evaluate unresolved specimen findings review. Maintain separate lifecycles for clinical report versions, draft change history, database schema versions, serialized draft format versions and template definition versions.

## 10. Concurrent editing

- **LOCK-01 · Approved.** Prevent simultaneous edits to the same report. Plan for server-enforced exclusive locks or renewable leases, with acquisition, normal release, session expiration, abandoned sessions, browser crashes and connection loss. Authorized forced release must be auditable. Block stale submissions from expired or superseded editors. Keep database transactions short and separate from interactive sessions.
- **LOCK-02 · Approved.** Protect canonical demographic updates independently of report locks so edits to different reports cannot overwrite newer patient data. **Deferred.** Implement locking and demographic conflict protection after design approval.

## 11. Users, roles and permissions

- **ROLE-01 · Approved.** Support extensible roles with individually defined permissions, possible multiple roles per user and resource-level access scopes. Separate technical administration and clinical authority. Preserve the identities of record creator, assigned pathologist, editor, reporting pathologist, authorizing clinician and amendment author. Account deactivation preserves audit attribution.
- **ROLE-02 · Deferred.** The initial Administrator role manages permitted users and templates, can read or create and correct records or edit drafts where specifically authorized, and can process deletion requests. It grants no automatic unrestricted clinical access or authority to rewrite completed reports, impersonate a pathologist or forge a signature.
- **ROLE-03 · Deferred.** Authorized pathologists read records, create and edit drafts, complete and sign reports and sign amendments, and can submit deletion requests. Changes to finalized clinical content use the amendment workflow. External clinicians read and export only authorized reports or records and have no report modification permission. Define detailed role scopes during lifecycle design.

## 12. Development Superadmin

- **DEV-01 · Approved.** Plan a Development Superadmin role or account for unrestricted project-owner access and testing of all application features, roles, permissions and lifecycle states in development and synthetic-data testing. Exclude these accounts and unrestricted developer access from clinical production. Prohibit hidden accounts, master passwords, hardcoded credentials and permanent backdoors.
- **DEV-02 · Approved.** Separate infrastructure ownership from application access. Routine backend connections use least-privilege database credentials. **Deferred.** Define development provisioning and production exclusion with the access-control implementation.

## 13. Security and privacy

- **SEC-01 · Approved.** Security and privacy must inform database and application design. Keep all local development, tests, fixtures, demos, screenshots, logs and documentation synthetic. Introduce real patient information only after the necessary security, privacy and operational safeguards have been implemented and verified.
- **SEC-02 · Deferred.** Before production clinical use, require authentication, secure sessions, MFA, backend-enforced resource-level authorization, least privilege, secure credentials and secrets, secure password hashing where applicable, parameterized queries, network isolation, encryption in transit and at rest including backups, protected audit logs, controlled record modifications and deletion, retention, transactional integrity, secure backups and tested disaster recovery. Protect against disclosure through logs, errors, analytics and third-party services. Require security testing, vulnerability management, GDPR and applicable healthcare data protection compliance.

## 14. Hosting and deployment

- **HOST-01 · Approved.** Develop and test locally without requiring external hosting. Keep development services off the public internet. Use environment-specific configuration and keep application architecture independent of database location. **Preferred.** Start with isolated clinical databases for independent laboratory installations. Shared multi-tenant SaaS is outside initial scope.
- **HOST-02 · Deferred.** Support secure deployment on laboratory-controlled private servers and potential secure external servers.

## 15. Interoperability

- **IOP-01 · Approved.** Keep explicit URI namespaces and string values suitable for repeatable [FHIR R4 Patient.identifier](https://hl7.org/fhir/R4/patient-definitions.html#Patient.identifier) mapping. Avoid coupling to a single national healthcare system. **Deferred.** Define the MII profile, mapping and exchange workflow when interoperability is implemented.

## 16. Testing and maintainability

- **ENG-01 · Approved.** Separate clinical records, report text, template definitions and rendering. Keep the template engine stateless, with explicit API contracts and reusable controls. Avoid speculative refactoring and unnecessary dependencies. Use current approved requirements for each change and follow [AGENTS.md](../AGENTS.md).
- **ENG-02 · Approved.** Add and run automated regression coverage for implemented functionality, especially cross-specimen isolation, draft preservation, contribution ranges, versions and validation failures. Report verification outcomes. **Deferred.** Provide openly distributable synthetic template fixtures so a clean checkout can run representative checks without private source material.

## 17. Future extensibility

- **EXT-01 · Approved.** Preserve clinical traceability as the application grows. Allow standardized terminology and diagnostic coding and future tissue blocks, cassettes, slides and digital pathology workflows. Plan for additional roles and evolving template tools without a fundamental redesign. **Deferred.** Implement these clinical workflows only in approved phases.

## 18. Unresolved architectural decisions

- **OPEN-01.** Select database technology and exact schema, migrations, storage representations, uniqueness scopes, accession numbering policy and record cardinalities. Define canonical versus draft boundaries, temporal and locale needs, cross-specimen diagnoses and durable historical references.
- **OPEN-02.** Decide patient matching, required identifiers and primary display policy, referring organization representation, legacy specimen metadata, draft compatibility and template version retention.
- **OPEN-03.** Define lease and demographic conflict behavior, scoped permissions and roles, formal completion, review and authorization, issued snapshot boundaries, amendment and restoration workflows, retention, deletion and hosting controls.

### Documented project-owner revisions

The independent laboratory supersedes the earlier single-hospital setting. Clinical version creation is tied to marking a report done; routine draft saves and formal signing remain separate. Earlier unrestricted readings of Administrator capabilities are superseded by scoped permissions and separate clinical authority. Retain the prototype hospital defaults as demonstration behavior. Use the [roadmap](roadmap.md) for phase sequencing and the [database design context](../DATABASE_DESIGN_CONTEXT.md) for the implementation inventory and verification evidence.
