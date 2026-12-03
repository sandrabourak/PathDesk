import { expect, test } from "@playwright/test";
import { trackContribution } from "../src/templateText";
import { blankSpecimen, commitTemplate, emptyDraft, updateSection, type TemplateForm } from "../src/report";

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

test("commits form and text together and rejects stale or overlapping updates", () => {
  let draft = emptyDraft({
    patient_id: "synthetic-p", patient_identifier: { system: "urn:synthetic", value: "test" },
    case_id: "synthetic-c", accession_number: "test", specimen_id: "a", specimen_identifier: "A",
  });
  draft.specimens.push(blankSpecimen("b", "B"));
  const form: TemplateForm = {
    templateId: "test", inputs: { example: "First" }, optional: ["example"], mode: "narrative",
    generatedText: "First", insertedText: "First",
  };
  const section = "clinical_information";
  draft = commitTemplate(draft, "a", section, { form, placement: "replace", expectedText: "" });
  const second = { ...form, generatedText: "Second", insertedText: "Second" };
  draft = commitTemplate(draft, "b", section, { form: second, placement: "append", expectedText: "First" });
  const edited = { ...form, inputs: { example: "Updated" }, insertedText: "Updated" };
  expect(() => commitTemplate(draft, "a", section, { form: edited, placement: "update", expectedText: "stale" })).toThrow();
  expect(draft.sections[section]).toBe("First\n\nSecond");
  const next = commitTemplate(draft, "a", section, { form: edited, placement: "update", expectedText: draft.sections[section] });
  expect(next.sections[section]).toBe("Updated\n\nSecond");
  expect(next.templateContributions.find(item => item.specimenId === "a")?.inputs).toEqual(edited.inputs);
  const manual = updateSection(next, "b", section, "Manual\n\nSecond");
  expect(() => commitTemplate(manual, "a", section, {
    form, placement: { start: 8, end: 14 }, expectedText: manual.sections[section],
  })).toThrow(/overlaps another template/);
  expect(manual.sections[section]).toBe("Manual\n\nSecond");
  expect(manual.templateContributions.find(item => item.specimenId === "a")?.inputs).toEqual(edited.inputs);
});
