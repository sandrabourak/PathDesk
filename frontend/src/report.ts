export const caseSections = {
  clinical_information: "Clinical information",
  comments: "Comments",
} as const;
export const specimenSections = {
  gross_description: "Gross description",
  microscopic_description: "Microscopic description",
  diagnosis: "Diagnosis",
} as const;

export type CaseSection = keyof typeof caseSections;
export type SpecimenSection = keyof typeof specimenSections;
export type Section = CaseSection | SpecimenSection;
export const sectionNames = { ...caseSections, ...specimenSections };

export type TemplateMode = "narrative" | "synoptic";
export type ChoiceInput = { choices: (string | null)[]; other: string };
export type TemplateInput = string | string[] | ChoiceInput;
export type TemplateForm = {
  templateId: string;
  optional: string[];
  inputs: Record<string, TemplateInput>;
  mode: TemplateMode;
  generatedText: string;
  insertedText: string;
};
export type TemplateContribution = TemplateForm & {
  specimenId: string;
  section: Section;
  location: ContributionLocation;
};
export type TemplateCommit = {
  form: TemplateForm;
  expectedText: string;
  placement: "append" | "replace" | "update" | TextRange;
};

type Identifier = { system: string; value: string };
export type SpecimenName = { name: string; specimen_type: string | null; anatomical_source: string | null };
export type Specimen = {
  id: string;
  identifier: string;
  collection_date: string;
  specimen_name: string;
  template_specimen_name: string | null;
  specimen_type: string | null;
  anatomical_source: string | null;
  sections: Record<SpecimenSection, string>;
};
export type Draft = {
  patientId: string;
  identifier: Identifier;
  firstName: string;
  lastName: string;
  birthDate: string;
  sex: string;
  caseId: string;
  accession: string;
  specimens: Specimen[];
  sections: Record<CaseSection, string>;
  templateContributions: TemplateContribution[];
  pathologist: string;
  example: boolean;
};
export type NewDraft = {
  patient_id: string;
  patient_identifier: Identifier;
  case_id: string;
  accession_number: string;
  specimen_id: string;
  specimen_identifier: string;
};

export function blankSpecimen(id: string, identifier: string): Specimen {
  return {
    id, identifier, collection_date: "", specimen_name: "", template_specimen_name: null,
    specimen_type: null, anatomical_source: null,
    sections: { gross_description: "", microscopic_description: "", diagnosis: "" },
  };
}

export function emptyDraft(data: NewDraft): Draft {
  return {
    patientId: data.patient_id, identifier: data.patient_identifier,
    firstName: "", lastName: "", birthDate: "", sex: "",
    caseId: data.case_id, accession: data.accession_number,
    specimens: [blankSpecimen(data.specimen_id, data.specimen_identifier)],
    sections: { clinical_information: "", comments: "" },
    templateContributions: [],
    pathologist: "", example: false,
  };
}

type ReportSnapshot = {
  patient: {
    id: string; identifiers: Identifier[]; full_name: string; birth_date: string | null;
    administrative_gender: string | null;
    cases: { id: string; accession_number: string;
      specimens: (Omit<Specimen, "sections" | "collection_date" | "specimen_name"> &
        { collection_date: string | null; specimen_name: string | null })[];
    }[];
  };
  case_id: string;
  reporting_pathologist: string;
  specimen_findings: ({ specimen_id: string } & Record<SpecimenSection, string | null>)[];
} & Record<CaseSection, string | null>;

const omittedIfBlank = (value: string) => value.trim() ? value : null;

export function reportSnapshot(draft: Draft): ReportSnapshot {
  return {
    patient: {
      id: draft.patientId,
      identifiers: [draft.identifier],
      full_name: [draft.firstName.trim(), draft.lastName.trim()].filter(Boolean).join(" "),
      birth_date: draft.birthDate || null,
      administrative_gender: omittedIfBlank(draft.sex),
      cases: [{
        id: draft.caseId, accession_number: draft.accession,
        specimens: draft.specimens.map(({ sections, ...specimen }) => ({
          ...specimen, specimen_name: omittedIfBlank(specimen.specimen_name),
          collection_date: specimen.collection_date || null,
        })),
      }],
    },
    case_id: draft.caseId,
    clinical_information: omittedIfBlank(draft.sections.clinical_information),
    comments: omittedIfBlank(draft.sections.comments),
    reporting_pathologist: draft.pathologist,
    specimen_findings: draft.specimens.map(({ id, sections }) => ({
      specimen_id: id,
      gross_description: omittedIfBlank(sections.gross_description),
      microscopic_description: omittedIfBlank(sections.microscopic_description),
      diagnosis: omittedIfBlank(sections.diagnosis),
    })),
  };
}

export function exampleDraft(report: ReportSnapshot): Draft {
  const selectedCase = report.patient.cases.find(item => item.id === report.case_id);
  if (!selectedCase) throw new Error("The synthetic example is missing its case.");
  const [firstName, ...lastName] = report.patient.full_name.split(" ");
  return {
    patientId: report.patient.id, identifier: report.patient.identifiers[0],
    firstName, lastName: lastName.join(" "), birthDate: report.patient.birth_date ?? "",
    sex: report.patient.administrative_gender ?? "", pathologist: report.reporting_pathologist,
    caseId: selectedCase.id, accession: selectedCase.accession_number, example: true,
    templateContributions: [],
    sections: {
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
          diagnosis: findings?.diagnosis ?? "",
        },
      };
    }),
  };
}

export function sectionText(draft: Draft, specimenId: string, section: Section): string {
  if (section in caseSections) return draft.sections[section as CaseSection];
  return draft.specimens.find(item => item.id === specimenId)?.sections[section as SpecimenSection] ?? "";
}

function writeSection(draft: Draft, specimenId: string, section: Section, value: string): Draft {
  if (section in caseSections) return { ...draft, sections: { ...draft.sections, [section]: value } };
  return {
    ...draft, specimens: draft.specimens.map(item => item.id === specimenId
      ? { ...item, sections: { ...item.sections, [section]: value } } : item),
  };
}
import { intersects, trackContribution, type ContributionLocation, type TextRange } from "./templateText";


export function sectionContributions(draft: Draft, specimenId: string, section: Section): TemplateContribution[] {
  return draft.templateContributions.filter(item =>
    item.section === section && (section in caseSections || item.specimenId === specimenId));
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
  if (before !== commit.expectedText || !draft.specimens.some(item => item.id === specimenId)) {
    throw new Error("The report changed. Reopen this template before applying the update.");
  }
  const { form, placement } = commit;
  const sectionForms = sectionContributions(draft, specimenId, section);
  const previous = sectionForms.find(item => item.specimenId === specimenId && item.templateId === form.templateId);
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
  templateContributions.push({ ...form, specimenId, section, location: form.insertedText
    ? { kind: "intact", start: range.start + prefix.length, end: range.start + insert.length }
    : { kind: "deleted" } });
  return { ...writeSection(draft, specimenId, section, after), templateContributions };
}
