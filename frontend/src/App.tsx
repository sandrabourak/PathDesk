import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { api, errorMessage, post } from "./api";
import {
  administrativeSexLabels, blankSpecimen, changeDraftSpecimen, commitTemplate, emptyDraft, exampleDraft, sectionContributions, sectionNames, sectionText,
  hasSpecimenFindings, normalizedSpecimenName, optionalFindings, primaryPatientIdentifier,
  specimenIdentityChanged, updatePrimaryPatientIdentifier, updateSection,
  type Draft, type NewDraft, type OptionalFinding, type Section, type Specimen, type SpecimenIdentity, type SpecimenName,
} from "./report";
import { TemplateDialog, type TemplateSummary } from "./TemplateDialog";
import { SearchableField, SpecimenNameField } from "./SpecimenNameField";
import { SpecimenList, specimenLabel, type SpecimenAction } from "./SpecimenList";
import { ErrorText, Field, Icon, Modal } from "./ui";
import { Logo } from "./Logo";
import { ReportPreview } from "./ReportPreview";

type EditorModal = "new" | "specimen" | "preview" | "library" | "settings" | null;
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

function NewReport({ close, create, pending, error }: {
  close: () => void; create: (data: object) => void; pending: boolean; error: string;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    create(Object.fromEntries(new FormData(event.currentTarget)));
  }
  return <Modal title="New report" subtitle="Enter identifiers for a synthetic case." close={close} size="small-modal">
    <form onSubmit={submit}>
      <div className="modal-scroll form-stack">
        <Field label="Patient identifier"><input autoFocus name="patient_identifier" autoComplete="off" required /></Field>
        <Field label="Case identifier or accession number"><input name="accession_number" autoComplete="off" required /></Field>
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

function Metadata({ draft, selected, select, update, add, catalog, onSpecimenAction }: {
  draft: Draft; selected?: Specimen; select: (id: string) => void; update: DraftEditor; add: () => void;
  onSpecimenAction: (id: string, action: SpecimenAction) => void;
  catalog: SpecimenName[];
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
    update(previous => ({
      ...previous, specimens: previous.specimens.map(item => item.id === selected?.id ? { ...item, ...fields } : item),
    }));
  }
  return <aside className="metadata" aria-label="Patient and specimen information">
    <section className="panel metadata-panel">
      <header className="panel-heading"><span className="section-icon"><Icon name="user" /></span><h2>Patient information</h2></header>
      <div className="form-stack">
        <Field label="Patient identifier"><input value={primaryPatientIdentifier(draft)?.value ?? ""} onChange={event =>
          update(previous => updatePrimaryPatientIdentifier(previous, event.target.value))} /></Field>
        <div className="field-pair">
          <Field label="First name"><input value={draft.givenNames}
            onChange={event => update(previous => ({ ...previous, givenNames: event.target.value }))} /></Field>
          <Field label="Last name"><input value={draft.familyName}
            onChange={event => update(previous => ({ ...previous, familyName: event.target.value }))} /></Field>
        </div>
        <div className="field-pair">
          <Field label="Date of birth"><input type="date" value={draft.birthDate}
            onChange={event => update(previous => ({ ...previous, birthDate: event.target.value }))} /></Field>
          <Field label="Sex (administrative)"><select value={draft.sex ?? ""}
            onChange={event => update(previous => ({ ...previous,
              sex: event.target.value ? event.target.value as keyof typeof administrativeSexLabels : null,
            }))}>
            <option value="">Select</option>
            {Object.entries(administrativeSexLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></Field>
        </div>
      </div>
    </section>
    <section className="panel metadata-panel">
      <header className="panel-heading"><h2>Case information</h2></header>
      <div className="form-stack">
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
        {selected && field("diagnosis", true)}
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
  const [selectedId, setSelectedId] = useState(initialDraft?.specimens[0]?.id ?? "");
  const [dirty, setDirty] = useState(false);
  const [modal, setModal] = useState<EditorModal>(null);
  const [target, setTarget] = useState<{ specimenId: string; section: Section } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [catalog, setCatalog] = useState<SpecimenName[]>([]);
  const [createRequest, setCreateRequest] = useState<AbortController | null>(null);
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
    if (createRequest) {
      createRequest.abort();
      setBusy(false);
      setCreateRequest(null);
    }
    setModal(null);
    setError("");
  }

  function allowReplacement() {
    return !dirty || window.confirm("Discard the current unsaved draft? It is only stored in this session.");
  }

  function openDraft(next: Draft, modified: boolean) {
    setRemoval(null);
    setDraft(next);
    setSelectedId(next.specimens[0]?.id ?? "");
    setDirty(modified);
    setModal(null);
  }

  async function create(data: object) {
    if (!allowReplacement()) return;
    const controller = new AbortController();
    setCreateRequest(controller);
    setBusy(true);
    setError("");
    try {
      const identifiers = await post<NewDraft>("/reports/drafts", data, controller.signal);
      if (!controller.signal.aborted) openDraft(emptyDraft(identifiers), true);
    } catch (error) {
      if (!controller.signal.aborted) setError(errorMessage(error));
    } finally {
      if (!controller.signal.aborted) { setBusy(false); setCreateRequest(null); }
    }
  }

  async function openExample() {
    if (!allowReplacement()) return;
    setBusy(true);
    setError("");
    try {
      openDraft(exampleDraft(await api<Parameters<typeof exampleDraft>[0]>("/reports/example")), false);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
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
  }

  function openNew() { setError(""); setModal("new"); }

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
        <a href="#workspace" aria-current="page"><Icon name="file" size={16} /> Reports</a>
        <button type="button" disabled aria-label="Patients (unavailable)" title="Patient records are unavailable in this milestone"><Icon name="user" size={16} /> Patients <span className="coming-label">Unavailable</span></button>
        <button type="button" onClick={() => setModal("library")}><Icon name="template" size={16} /> Templates</button>
        <button type="button" onClick={() => setModal("settings")}>Settings</button>
      </nav>
      <button className="button primary nav-new" type="button" onClick={openNew} disabled={busy}><Icon name="plus" size={17} /> New report</button>
    </div></header>
    <main className="workspace" id="workspace">
      <div className="workspace-heading">
        <div><p className="breadcrumb">Reports{draft && <><Icon name="chevron" size={13} /> {draft.accession}</>}</p>
          <h1>{draft ? "Report editor" : "Reports"}</h1>
          {draft && <p className="workspace-subtitle">{draft.example ? "Synthetic example" : `Accession ${draft.accession}`}</p>}
        </div>
        {draft && <div className="workspace-actions"><span className="draft-label">Draft</span>
          <button className="button secondary" onClick={() => setModal("preview")}><Icon name="eye" size={17} /> Preview report</button>
        </div>}
      </div>
      <div className="session-notice"><Icon name="info" size={17} />
        <p><strong>Temporary session.</strong> Use synthetic data only. Drafts are lost when this session resets.</p></div>
      {!draft && <section className="panel welcome" aria-labelledby="welcome-title">
        <span className="welcome-icon section-icon"><Icon name="file" size={28} /></span>
        <h2 id="welcome-title">Start a pathology report</h2>
        <p>Create a draft for a synthetic case or open an example with two specimens.</p>
        <div className="welcome-actions">
          <button className="button primary" onClick={openNew} disabled={busy}><Icon name="plus" size={16} /> New report</button>
          <button className="button secondary" onClick={openExample} disabled={busy}>Open synthetic example <Icon name="arrow" size={16} /></button>
        </div>
        {!modal && <ErrorText message={error} />}
      </section>}
      {removal && <div className="specimen-undo">
        <p role="status">Specimen removed. Undo is available until the next draft edit.</p>
        <button type="button" className="button secondary" onClick={undoRemoval}>Undo removal</button>
      </div>}
      {draft && <div className="workspace-grid">
        <Metadata draft={draft} selected={selected} select={setSelectedId} update={update} catalog={catalog}
          add={() => setModal("specimen")} onSpecimenAction={(id, action) => setSpecimenAction({ id, action })} />
        <ReportEditor draft={draft} selected={selected} update={update} onTemplate={section =>
          setTarget({ specimenId: selected?.id ?? "", section })} />
      </div>}
    </main>
    {modal === "new" && <NewReport close={close} create={create} pending={busy} error={error} />}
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
