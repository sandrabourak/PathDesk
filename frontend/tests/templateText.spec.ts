import { expect, test } from "@playwright/test";
import { intersects, trackContribution } from "../src/templateText";
import {
  blankSpecimen, changeDraftSpecimen, commitTemplate, emptyDraft, exampleDraft, reportSnapshot, specimenIdentityChanged, updateSection,
  type Section, type TemplateForm,
} from "../src/report";

test("tracks typing, deletion, copy, paste, undo and large replacements conservatively", () => {
  const before = "Manual.\n\nGenerated finding.\n\nAfter.";
  const text = "Generated finding.";
  const location = { kind: "intact" as const, start: 9, end: 9 + text.length };
  const typed = "abc " + before;
  const shifted = { kind: "intact" as const, start: 13, end: 13 + text.length };
  expect(trackContribution(before, typed, location, text)).toEqual(shifted);
  expect(trackContribution(typed, before, shifted, text)).toEqual(location);
  expect(trackContribution(before, before, location, text)).toEqual(location);
  expect(trackContribution(before, before + " " + text, location, text)).toEqual(location);
  expect(trackContribution(text, text + text, { kind: "intact", start: 0, end: text.length }, text))
    .toEqual({ kind: "changed" });
  const edited = before.replace("finding", "observation");
  const changed = trackContribution(before, edited, location, text);
  expect(changed).toEqual({ kind: "changed" });
  expect(trackContribution(edited, before, changed, text)).toEqual({ kind: "changed" });
  const deleted = trackContribution(before, before.replace(text, ""), location, text);
  expect(deleted).toEqual({ kind: "deleted" });
  expect(trackContribution(before.replace(text, ""), before, deleted, text)).toEqual({ kind: "deleted" });
  expect(trackContribution(before, "Completely rewritten section.", location, text)).toEqual({ kind: "changed" });
  expect(trackContribution(before, "", location, text)).toEqual({ kind: "deleted" });
});

test("specimen-owned updates guard historical context independently of location and review", () => {
  const draft = emptyDraft({
    report_id: "synthetic-report", patient_id: "synthetic-p",
    patient_identifier: { system: "urn:synthetic", value: "test" },
    case_id: "synthetic-c", accession_number: "test", specimen_id: "a", specimen_identifier: "A",
  });
  const a = draft.specimens[0];
  const before = { ...a, specimen_name: "Gastric biopsy", template_specimen_name: "Gastric biopsy",
    specimen_type: "Endoscopic biopsy", anatomical_source: "Stomach" };
  draft.specimens[0] = before;
  expect(specimenIdentityChanged(before, { ...before, specimen_name: " gastric   BIOPSY " })).toBe(false);
  expect(specimenIdentityChanged(before, { ...before, specimen_type: "Resection" })).toBe(true);
  expect(specimenIdentityChanged(before, { ...before, anatomical_source: "Colon" })).toBe(true);
  const context = { specimenId: a.id, specimenIdentifier: a.identifier, catalogName: "Gastric biopsy",
    specimenType: "Endoscopic biopsy", anatomicalSource: "Stomach" };
  const form: TemplateForm = { templateId: "synthetic", templateVersion: "1", optional: [], inputs: {},
    mode: "narrative", generatedText: "Synthetic finding.", insertedText: "Synthetic finding." };
  const section = "gross_description";
  const populated = commitTemplate(draft, a.id, section, { context, form, expectedText: "", placement: "append" });
  const saved = populated.templateContributions[0];
  const metadataCorrection = { ...populated, specimens: [
    { ...populated.specimens[0], identifier: "A-01", collection_date: "2026-03-10", fixative_preservation: "Synthetic medium" },
  ] };
  const update = { context, form, expectedText: form.insertedText, placement: "update" as const, contributionId: saved.id };
  expect(commitTemplate(metadataCorrection, a.id, section, update).templateContributions[0]).toEqual(saved);
  const relabelled = { ...metadataCorrection, specimens: [
    { ...metadataCorrection.specimens[0], anatomical_source: "Colon", findingsReviewRequired: false },
  ] };
  expect(() => commitTemplate(relabelled, a.id, section, update)).toThrow(/different specimen context/);
  expect(relabelled.templateContributions[0]).toEqual(saved);
  expect(saved.location.kind).toBe("intact");
  const reset = changeDraftSpecimen(relabelled, a.id, "reset");
  expect(reset.specimens[0]).toMatchObject({
    id: a.id, identifier: "A-01", anatomical_source: "Colon", specimen_type: "Endoscopic biopsy",
    template_specimen_name: "Gastric biopsy", collection_date: "2026-03-10", fixative_preservation: "Synthetic medium",
    sections: a.sections, expandedFindings: [], findingsReviewRequired: false,
  });
  expect(reset.templateContributions).toEqual([]);
});

test("commits form and text together and rejects stale or overlapping updates", () => {
  let draft = emptyDraft({
    report_id: "11b88d94-24b7-4a2d-b09b-168de0261707",
    patient_id: "synthetic-p", patient_identifier: { system: "urn:synthetic", value: "test" },
    case_id: "synthetic-c", accession_number: "test", specimen_id: "a", specimen_identifier: "A",
  });
  draft.specimens.push(blankSpecimen("b", "B"));
  draft.specimens.forEach(item => { item.template_specimen_name = "Synthetic biopsy"; });
  const context = (specimenId: string) => ({
    specimenId, specimenIdentifier: specimenId.toUpperCase(), catalogName: "Synthetic biopsy",
    specimenType: null, anatomicalSource: null,
  });
  const form: TemplateForm = {
    templateId: "test", templateVersion: "1", inputs: { example: "First" }, optional: ["example"], mode: "narrative",
    generatedText: "First", insertedText: "First",
  };
  const section = "clinical_information";
  const reportId = draft.reportId;
  draft = commitTemplate(draft, "a", section, { form, context: context("a"), placement: "replace", expectedText: "" });
  const firstId = draft.templateContributions[0].id;
  expect(firstId).toMatch(/^[a-f0-9-]{36}$/);
  expect(draft.reportId).toBe(reportId);
  const second = { ...form, generatedText: "Second", insertedText: "Second" };
  draft = commitTemplate(draft, "b", section, { form: second, context: context("b"), placement: "append", expectedText: "First" });
  expect(draft.templateContributions[1].id).not.toBe(firstId);
  expect(draft.templateContributions.map(item => item.owner.scope)).toEqual(["report", "report"]);
  expect(() => commitTemplate(draft, "a", section, {
    form, context: context("a"), placement: "append", expectedText: draft.sections[section],
  })).toThrow(/duplicate/);
  const edited = { ...form, inputs: { example: "Updated" }, insertedText: "Updated" };
  expect(() => commitTemplate(draft, "a", section, { form: edited, context: context("a"), contributionId: firstId,
    placement: "update", expectedText: "stale" })).toThrow();
  expect(draft.sections[section]).toBe("First\n\nSecond");
  const next = commitTemplate(draft, "b", section, { form: edited, context: context("a"), contributionId: firstId,
    placement: "update", expectedText: draft.sections[section] });
  expect(next.reportId).toBe(draft.reportId);
  expect(next.sections[section]).toBe("Updated\n\nSecond");
  expect(next.templateContributions.find(item => item.id === firstId)?.inputs).toEqual(edited.inputs);
  const contributions = structuredClone(next.templateContributions);
  expect(reportSnapshot(next).clinical_information).toBe("Updated\n\nSecond");
  expect(next.templateContributions).toEqual(contributions);
  const manual = updateSection(next, "b", section, "Manual\n\nSecond");
  const protectedForm = manual.templateContributions.find(item => item.context.specimenId === "b")!;
  const applyAt = (start: number, end = start) => commitTemplate(manual, "a", section, {
    form: { ...form, insertedText: "🧪" }, context: context("a"), contributionId: firstId,
    placement: { start, end }, expectedText: manual.sections[section],
  });
  for (const [start, end] of [[9, 9], [6, 10], [0, 14], [8, 14]]) {
    expect(() => applyAt(start, end)).toThrow(/overlaps another template/);
  }
  for (const cursor of [0, 8, 14]) {
    const updated = applyAt(cursor);
    const shift = cursor <= 8 ? 2 : 0;
    expect(updated.templateContributions.find(item => item.id === protectedForm.id))
      .toEqual({ ...protectedForm, location: { kind: "intact", start: 8 + shift, end: 14 + shift } });
    expect(updated.templateContributions.find(item => item.id === firstId)?.location)
      .toEqual({ kind: "intact", start: cursor, end: cursor + 2 });
  }
  expect(intersects({ start: 7, end: 8 }, { start: 8, end: 14 })).toBe(false);
  expect(intersects({ start: 14, end: 15 }, { start: 8, end: 14 })).toBe(false);
  expect(manual.sections[section]).toBe("Manual\n\nSecond");
  expect(manual.templateContributions.find(item => item.id === firstId)?.inputs).toEqual(edited.inputs);
  expect(manual.templateContributions.find(item => item.id === firstId)?.location.kind).toBe("changed");
  expect(updateSection(manual, "b", section, "").templateContributions.find(item => item.id === firstId)?.location.kind)
    .toBe("deleted");
  expect(changeDraftSpecimen(manual, "a", "remove").templateContributions.find(item => item.id === firstId)?.context)
    .toEqual(context("a"));
  expect(manual.reportId).toBe(draft.reportId);
});

test("serialized reports preserve identity, name components and narrative content", () => {
  let draft = emptyDraft({
    report_id: "11b88d94-24b7-4a2d-b09b-168de0261707",
    patient_id: "synthetic-p", patient_identifier: { system: "urn:synthetic", value: "test" },
    case_id: "synthetic-c", accession_number: "test", specimen_id: "a", specimen_identifier: "A",
  });
  expect(reportSnapshot(draft).patient.administrative_gender).toBeNull();
  draft = { ...draft, givenNames: "Élodie Anne-Marie", familyName: "de l’Étoile 山田", sex: "unknown",
    specimens: [...draft.specimens, blankSpecimen("b", "B")] };
  const sections: Section[] = [
    "clinical_information", "comments", "diagnosis", "gross_description", "microscopic_description",
    "immunohistochemistry", "special_stains", "molecular_studies",
  ];
  const whitespace = " \n\t\u00a0\u0085\ufeff";
  const multiline = "  α positive ≥ 2+\n\n  • 10 µm, β-catenin\n\t";
  for (const section of sections) {
    draft = updateSection(draft, "a", section, multiline);
    const snapshot = reportSnapshot(draft);
    expect(section in snapshot ? snapshot[section as "diagnosis" | "clinical_information" | "comments"]
      : snapshot.specimen_findings[0][section as keyof typeof snapshot.specimen_findings[0]]).toBe(multiline);
    const blank = updateSection(draft, "a", section, whitespace);
    const blankSnapshot = reportSnapshot(blank);
    expect(section in blankSnapshot ? blankSnapshot[section as "diagnosis" | "clinical_information" | "comments"]
      : blankSnapshot.specimen_findings[0][section as keyof typeof blankSnapshot.specimen_findings[0]]).toBeNull();
    expect(section in blank.sections ? blank.sections[section as keyof typeof blank.sections]
      : blank.specimens[0].sections[section as keyof typeof blank.specimens[0]["sections"]]).toBe(whitespace);
  }
  const serialized = reportSnapshot(draft);
  const restored = exampleDraft(JSON.parse(JSON.stringify(serialized)));
  expect(restored).toMatchObject({ reportId: draft.reportId, givenNames: draft.givenNames, familyName: draft.familyName, sex: "unknown" });
  expect(reportSnapshot(restored)).toEqual(serialized);
  expect(changeDraftSpecimen(restored, "a", "reset").reportId).toBe(draft.reportId);
  expect(changeDraftSpecimen(restored, "b", "remove").reportId).toBe(draft.reportId);
});
