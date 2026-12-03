# PathoDesk development instructions

- Follow [the requirements](docs/requirements.md) and work one approved milestone at a time. Milestone 4 covers the local graphical report editor and API. Wait for explicit approval before starting milestone 5.
- Explain important architecture decisions and unfamiliar technologies in terms of the workflow they support. Ask before adding major dependencies or changing established requirements. Introduce tooling only when the current milestone needs it.
- Keep clinical records, report text, template definitions, and rendering logic separate. Keep UI components independent of individual template definitions. Preserve patient, case, and specimen identity and associations through every workflow.
- Use exclusively synthetic patient data in fixtures, screenshots, logs, demos, and documentation. Run development services locally and keep them off the public internet.
- Treat template output as editable draft text. Require explicit user action before inserting it or replacing existing text. Render only explicitly supplied findings with deterministic logic. Diagnosis content comes from the pathologist.
- Document each template's source, version, clinical review status, and licensing or redistribution constraints. Use original educational prototype content and label it accordingly. Obtain permission before redistributing proprietary protocols.
- Add automated tests alongside implemented functionality. Cover normal workflows and relevant failure cases, including cross-specimen isolation, draft preservation, and version integrity when those features are introduced. Run the relevant checks and report what was verified.
- Keep the README, requirements, and roadmap in sync with approved scope and behavior.
- Follow [the PathoDesk brand guidelines](BRAND_GUIDELINES.md) for all user interface work. Use the existing typography tokens and Logo component, and preserve the approved cell master.
