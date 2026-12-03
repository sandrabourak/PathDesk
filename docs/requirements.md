# Functional requirements

## Records and identifiers

- Model Patient → Case → Specimen. A patient can have multiple cases, and a case can have multiple specimens. Give each entity a stable, independently identifiable internal ID.
- Support human-readable patient identifiers, case accession numbers, and specimen identifiers. Keep business identifiers separate from internal IDs.
- Support mapping patient identifiers to the repeatable HL7 FHIR R4 Patient.identifier structure. Defer full FHIR interoperability. [HL7 R4 Patient.identifier](https://hl7.org/fhir/R4/patient-definitions.html#Patient.identifier)

## Pathology reports

- Include patient identification and demographics, case identification, specimen identification, collection date, and an editable specimen name. Retain known specimen type and anatomical source as optional metadata.
- Present report sections in this order: Diagnosis, Clinical information, Gross description, Microscopic description, and Comments. Clinical information combines history and findings. Existing case-level diagnostic summaries are preserved in Comments under a labelled legacy heading.
- Preserve the association between each specimen and its findings when a case includes multiple specimens.
- Include the reporting pathologist's name and signature and finalization information.
- Allow manual entry and editing of draft sections.
- Provide an on-screen reading-size preference for the graphical report editor and preview. Store the preference locally in the browser until user accounts are available. Keep it independent of report data and print formatting.

## Specimen-specific reporting assistant

- Provide a large template selection dialog associated with a report section. Match the confirmed catalog specimen name and report section. Derive deduplicated suggestions from the template catalog and allow custom names for manual reporting and preview. Let the user add optional elements with a plus control.
- Define templates in machine-readable JSON separate from patient-specific content. Reuse the engine across specimen types and report sections.
- Eventually support single and multiple choices, integers, decimals, measurements with units, free text, other/specify options, required and optional elements, conditional elements, and groups.
- Milestone 3 supports category and group labels, measurement ranges, and a terminal workflow that selects a compatible specimen, collects values, and previews draft text.
- Milestone 4 provides the graphical template dialog, renders controls from JSON definitions, and offers explicit append, replace, and cancel choices for existing report text.
- An educational endoscopic biopsy gross description template could support fragment count, length, width, depth, colour, consistency, and additional findings.

## Text generation

- Generate narrative and synoptic label-and-value output deterministically from the pathologist's input. Support patterns with placeholders, related values combined into sentences, singular and plural forms, measurement formatting, conditional phrases, and grammatical omission of unselected elements.
- Keep generated text fully editable. Require an explicit action to insert it or replace existing content. Preserve existing text when the user cancels or generation fails.
- Generate only findings explicitly supplied by the pathologist. Autonomous clinical diagnosis generation is prohibited.
- Distinguish an omitted element from an explicit finding of absence or an explicit inability to assess. An omitted element produces no text.

## Persistence and integrity

- Store completed and edited report sections as text. Individual template selections may remain transient in the initial version.
- The graphical prototype holds one synthetic draft in browser memory and warns about discarding unsaved changes. Confirmed template forms and their contributions remain editable for the active draft. Each confirmation commits the form and report text together. Ambiguous or deleted contributions require explicit placement before updating, and cancel preserves the last confirmed state.
- The eventual database must support patients, cases, specimens, reports, report versions, template definitions and versions, users, audit events, and deletion requests.
- Preserve finalized reports. An amendment must retain previous versions and capture a documented reason and signature.
- Design deletion around medical record retention and auditability.

## Roles and audit

| Role | Authorized capabilities | Restrictions |
| --- | --- | --- |
| Administrator | Read and create records, edit drafts, perform authorized administrative corrections, manage templates and users, and process deletion requests | Cannot impersonate a pathologist or forge a clinical signature |
| Pathologist | Read authorized records, create reports, edit drafts, finalize and sign reports, sign amendments with a documented reason, and submit deletion requests | Finalized content can only change through the amendment workflow |
| External clinician | Read and export authorized reports | Cannot modify reports |

Eventually audit record reads, exports, creation, modification, signing, amendments, and deletion.

## Clinical references

- Inform template design with applicable RCPath Tissue Pathways, ICCR datasets, CAP Cancer Protocols, relevant German reporting guidelines, and MII Pathologie-Befund FHIR implementation guidance.
- Record each template's source, version, and clinical review status. Respect licensing and redistribution restrictions. Permission is required to copy entire proprietary reporting protocols into the repository.
- Label initial templates as educational prototypes. Claims of clinical validation require actual review and validation.

## Deployment and security

- Eventually support deployment on a hospital network and secure remote deployment.
- Provide authentication, backend-enforced authorization, encrypted connections, protected audit logs, secure backups, and report integrity.
- Use exclusively synthetic patient data and keep development versions off the public internet.
