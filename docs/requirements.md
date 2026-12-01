# Functional requirements

## Records and identifiers

- Model Patient → Case → Specimen. A patient can have multiple cases, and a case can have multiple specimens. Give each entity a stable, independently identifiable internal ID.
- Support human-readable patient identifiers, case accession numbers, and specimen identifiers. Keep business identifiers separate from internal IDs.
- Support mapping patient identifiers to the repeatable HL7 FHIR R4 Patient.identifier structure. Defer full FHIR interoperability. [HL7 R4 Patient.identifier](https://hl7.org/fhir/R4/patient-definitions.html#Patient.identifier)

## Pathology reports

- Include patient identification and demographics, case identification, specimen identification, collection date, specimen type, and anatomical source.
- Support clinical findings and relevant clinical history, gross and microscopic descriptions, diagnosis and diagnostic summary, and optional comments.
- Preserve the association between each specimen and its findings when a case includes multiple specimens.
- Include the reporting pathologist's name and signature and finalization information.
- Allow manual entry and editing of draft sections.

## Specimen-specific reporting assistant

- Provide a large template selection dialog associated with a report section. Show reporting elements relevant to the selected specimen type and anatomical source. Let the user add optional elements with a plus control.
- Define templates in machine-readable JSON separate from patient-specific content. Reuse the engine across specimen types and report sections.
- Eventually support single and multiple choices, integers, decimals, measurements with units, free text, other/specify options, required and optional elements, conditional elements, and groups.
- An educational endoscopic biopsy gross description template could support fragment count, length, width, depth, colour, consistency, and additional findings.

## Text generation

- Generate narrative and synoptic label-and-value output deterministically from the pathologist's input. Support patterns with placeholders, related values combined into sentences, singular and plural forms, measurement formatting, conditional phrases, and grammatical omission of unselected elements.
- Keep generated text fully editable. Require an explicit action to insert it or replace existing content. Preserve existing text when the user cancels or generation fails.
- Generate only findings explicitly supplied by the pathologist. Autonomous clinical diagnosis generation is prohibited.

## Persistence and integrity

- Store completed and edited report sections as text. Individual template selections may remain transient in the initial version.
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
