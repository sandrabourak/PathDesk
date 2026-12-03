import { useEffect, useId, useState, type FormEvent } from "react";
import { api, errorMessage, post } from "./api";
import {
  blankSpecimen, commitTemplate, emptyDraft, exampleDraft, reportSnapshot, sectionContributions, sectionNames, sectionText,
  updateSection, type Draft, type NewDraft, type Section, type Specimen, type SpecimenName,
} from "./report";
import { TemplateDialog, type TemplateSummary } from "./TemplateDialog";
import { SpecimenNameField } from "./SpecimenNameField";
import { ErrorText, Field, Icon, Modal } from "./ui";
import { Logo } from "./Logo";

type EditorModal = "new" | "specimen" | "preview" | "library" | "settings" | null;
const readingSizes = ["compact", "comfortable", "large", "extra-large"] as const;
type ReadingSize = typeof readingSizes[number];
const readingSizeKey = "pathodesk.report-reading-size";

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

function ReportPreview({ draft, close }: { draft: Draft; close: () => void }) {
  const [result, setResult] = useState<{ text?: string; error?: string } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    post<{ text: string }>("/reports/preview", reportSnapshot(draft), controller.signal)
      .then(data => { if (!controller.signal.aborted) setResult(data); })
      .catch(error => { if (!controller.signal.aborted) setResult({ error: errorMessage(error) }); });
    return () => controller.abort();
  }, [draft]);
  return <Modal title="Report preview" subtitle={draft.accession} close={close} size="preview-modal">
    <div className="modal-scroll">
      {result ? <><ErrorText message={result.error ?? ""} />{result.text && <pre className="report-preview">{result.text}</pre>}</>
        : <p role="status">Validating draft and generating preview…</p>}
    </div>
    <footer className="modal-footer"><button className="button secondary" onClick={close}>Back to report</button></footer>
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

function Metadata({ draft, selected, select, update, add, catalog }: {
  draft: Draft; selected: Specimen; select: (id: string) => void; update: DraftEditor; add: () => void;
  catalog: SpecimenName[];
}) {
  function updateSpecimen(fields: Partial<Omit<Specimen, "id" | "sections">>) {
    update(previous => ({
      ...previous, specimens: previous.specimens.map(item => item.id === selected.id ? { ...item, ...fields } : item),
    }));
  }
  return <aside className="metadata" aria-label="Patient and specimen information">
    <section className="panel metadata-panel">
      <header className="panel-heading"><span className="section-icon"><Icon name="user" /></span><h2>Patient information</h2></header>
      <div className="form-stack">
        <Field label="Patient identifier"><input value={draft.identifier.value} onChange={event =>
          update(previous => ({ ...previous, identifier: { ...previous.identifier, value: event.target.value } }))} /></Field>
        <div className="field-pair">
          <Field label="First name"><input value={draft.firstName}
            onChange={event => update(previous => ({ ...previous, firstName: event.target.value }))} /></Field>
          <Field label="Last name"><input value={draft.lastName}
            onChange={event => update(previous => ({ ...previous, lastName: event.target.value }))} /></Field>
        </div>
        <div className="field-pair">
          <Field label="Date of birth"><input type="date" value={draft.birthDate}
            onChange={event => update(previous => ({ ...previous, birthDate: event.target.value }))} /></Field>
          <Field label="Sex (administrative)"><select value={draft.sex}
            onChange={event => update(previous => ({ ...previous, sex: event.target.value }))}>
            <option value="">Select</option><option value="female">Female</option><option value="male">Male</option>
            <option value="other">Other</option><option value="unknown">Unknown</option>
          </select></Field>
        </div>
      </div>
    </section>
    <section className="panel metadata-panel">
      <header className="panel-heading split-heading"><div><span className="section-icon"><Icon name="specimen" /></span>
        <h2>Specimens</h2></div><button className="button secondary compact" onClick={add}><Icon name="plus" size={14} /> Add specimen</button></header>
      <ul className="specimen-list" aria-label="Case specimens">
        {draft.specimens.map(item => <li key={item.id}>
          <button type="button" aria-pressed={item.id === selected.id} onClick={() => select(item.id)}>
            <span className="specimen-id" aria-hidden="true">{item.identifier.slice(0, 3) || "—"}</span>
            <span><strong>Specimen {item.identifier || "(unlabelled)"}</strong>
              <small>{item.specimen_name || "Details pending"}</small></span>
            {item.id === selected.id && <Icon name="check" size={16} />}
          </button>
        </li>)}
      </ul>
      <div className="form-stack">
        <div className="field-pair">
          <Field label="Specimen identifier"><input value={selected.identifier}
            onChange={event => updateSpecimen({ identifier: event.target.value })} /></Field>
          <Field label="Collection date"><input type="date" value={selected.collection_date}
            onChange={event => updateSpecimen({ collection_date: event.target.value })} /></Field>
        </div>
        <SpecimenNameField key={selected.id} value={selected.specimen_name} catalog={catalog}
          onEdit={name => updateSpecimen({ specimen_name: name, template_specimen_name: null,
            specimen_type: null, anatomical_source: null })}
          onSelect={entry => updateSpecimen({ specimen_name: entry.name, template_specimen_name: entry.name,
            specimen_type: entry.specimen_type, anatomical_source: entry.anatomical_source })} />
      </div>
    </section>
  </aside>;
}

function SectionField({ section, value, change, openTemplate }: {
  section: Section; value: string; change: (value: string) => void; openTemplate?: () => void;
}) {
  const id = useId();
  const name = sectionNames[section];
  const Heading = section === "diagnosis" || section === "clinical_information" ? "h3" : "h4";
  return <div className="report-field" data-section={section}>
    <div className="report-field-heading">
      <Heading><label htmlFor={id}>{name}</label></Heading>
      {openTemplate && <button className="icon-button template-trigger" type="button"
        title={`Open ${name.toLowerCase()} template`} aria-label={`Open templates for ${name}`} onClick={openTemplate}>
        <Icon name="template" size={17} />
      </button>}
    </div>
    <textarea id={id} rows={section === "diagnosis" ? 3 : 2}
      placeholder={`Enter ${name.toLowerCase()}…`} value={value}
      onChange={event => change(event.target.value)} />
  </div>;
}

function ReportEditor({ draft, selected, update, onTemplate }: {
  draft: Draft; selected: Specimen; update: DraftEditor; onTemplate: (section: Section) => void;
}) {
  function field(section: Section, withTemplate = false) {
    return <SectionField key={section} section={section} value={sectionText(draft, selected.id, section)}
      change={value => update(previous => updateSection(previous, selected.id, section, value))}
      openTemplate={withTemplate ? () => onTemplate(section) : undefined} />;
  }
  return <section className="panel report-editor" aria-label="Report editor">
    <header className="panel-heading"><span className="section-icon"><Icon name="file" /></span><h2>Report content</h2></header>
    <div className="editor-body">
      <div className="editor-group">
        {field("diagnosis", true)}
        {field("clinical_information", true)}
      </div>
      <section className="editor-group"><h3 className="report-group-title">Specimen findings</h3>
        {field("gross_description", true)}
        {field("microscopic_description", true)}
      </section>
      <section className="editor-group"><h3 className="report-group-title">Report details</h3>{field("comments")}
        <Field label="Reporting pathologist"><input value={draft.pathologist}
          onChange={event => update(previous => ({ ...previous, pathologist: event.target.value }))} /></Field>
      </section>
    </div>
  </section>;
}

export function App() {
  const [readingSize, setReadingSize] = useState(initialReadingSize);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [dirty, setDirty] = useState(false);
  const [modal, setModal] = useState<EditorModal>(null);
  const [target, setTarget] = useState<{ specimenId: string; section: Section } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [catalog, setCatalog] = useState<SpecimenName[]>([]);
  const [createRequest, setCreateRequest] = useState<AbortController | null>(null);
  const selected = draft?.specimens.find(item => item.id === selectedId);
  const targetSpecimen = target && draft?.specimens.find(item => item.id === target.specimenId);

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
    setDraft(previous => previous ? edit(previous) : previous);
    setDirty(true);
  }

  function openNew() { setError(""); setModal("new"); }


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
      {draft && selected && <div className="workspace-grid">
        <Metadata draft={draft} selected={selected} select={setSelectedId} update={update} catalog={catalog}
          add={() => setModal("specimen")} />
        <ReportEditor draft={draft} selected={selected} update={update} onTemplate={section =>
          setTarget({ specimenId: selected.id, section })} />
      </div>}
    </main>
    {modal === "new" && <NewReport close={close} create={create} pending={busy} error={error} />}
    {modal === "specimen" && draft && <AddSpecimen close={close} specimens={draft.specimens} add={specimen => {
      update(previous => ({ ...previous, specimens: [...previous.specimens, specimen] }));
      setSelectedId(specimen.id); close();
    }} />}
    {modal === "preview" && draft && <ReportPreview draft={draft} close={close} />}
    {modal === "library" && <TemplateLibrary close={close} />}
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
    {target && targetSpecimen && draft && <TemplateDialog specimen={targetSpecimen} section={target.section}
      current={sectionText(draft, target.specimenId, target.section)} onClose={() => setTarget(null)}
      contributions={sectionContributions(draft, target.specimenId, target.section)}
      onCommit={command => {
        const next = commitTemplate(draft, target.specimenId, target.section, command);
        setDraft(next);
        setDirty(true);
        setTarget(null);
      }} />}
  </>;
}
