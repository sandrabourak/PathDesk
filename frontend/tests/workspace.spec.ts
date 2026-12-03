import { expect, test, type Page } from "@playwright/test";

async function openExample(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Open synthetic example" }).click();
  await expect(page.getByRole("heading", { name: "Report editor" })).toBeVisible();
}

test("creates a report, edits patient and two specimens, and previews the complete draft", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: /Patients/ })).toBeDisabled();
  await page.getByRole("banner").getByRole("button", { name: "New report" }).click();
  const creation = page.getByRole("dialog", { name: "New report" });
  await creation.getByLabel("Patient identifier").fill("SYN-P-02");
  await creation.getByLabel("Case identifier or accession number").fill("SYN-CASE-05");
  await creation.getByLabel("Initial specimen identifier").fill("A");
  await creation.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Report editor" })).toBeVisible();
  await page.getByRole("button", { name: "Preview report" }).click();
  await expect(page.getByRole("alert")).toContainText("Patient name");
  await page.getByRole("button", { name: "Back to report" }).click();
  await page.getByLabel("First name").fill("Synthetic");
  await page.getByLabel("Last name").fill("Example");
  await page.getByLabel("Date of birth").fill("1980-05-12");
  await page.getByLabel("Sex (administrative)").selectOption("unknown");
  await page.getByRole("combobox", { name: "Specimen name" }).fill("Gastric antrum biopsy");
  await page.getByRole("option", { name: "Gastric antrum biopsy", exact: true }).click();
  await page.getByLabel("Collection date").fill("2026-01-15");
  await page.getByLabel("Gross description", { exact: true }).fill("Synthetic first specimen.");
  await expect(page.getByRole("region", { name: "Report editor" }).locator("textarea"))
    .toHaveCount(5);
  const editorFields = page.getByRole("region", { name: "Report editor" }).locator("textarea");
  await expect(editorFields.nth(0)).toHaveAccessibleName("Diagnosis");
  await expect(editorFields.nth(1)).toHaveAccessibleName("Clinical information");
  await expect(editorFields.nth(2)).toHaveAccessibleName("Gross description");
  await expect(editorFields.nth(3)).toHaveAccessibleName("Microscopic description");
  await expect(editorFields.nth(4)).toHaveAccessibleName("Comments");
  await page.getByLabel("Diagnosis", { exact: true }).fill("Synthetic diagnosis A.");
  await page.getByLabel("Microscopic description", { exact: true }).fill("Synthetic microscopic description.");
  await page.getByLabel("Clinical information", { exact: true }).fill("Synthetic clinical information.");
  await page.getByLabel("Comments").fill("Synthetic comment.");
  await page.getByLabel("Reporting pathologist").fill("Dr. Example");
  await page.getByRole("button", { name: "Add specimen" }).click();
  const add = page.getByRole("dialog", { name: "Add specimen" });
  await add.getByLabel("New specimen identifier").fill("A");
  await add.getByRole("button", { name: "Add specimen" }).click();
  await expect(add.getByRole("alert")).toContainText("already in the case");
  await add.getByLabel("New specimen identifier").fill("B");
  await add.getByRole("button", { name: "Add specimen" }).click();
  await expect(page.getByRole("button", { name: /Specimen B/ })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("combobox", { name: "Specimen name" }).fill("Duodenal biopsy");
  await page.getByRole("option", { name: "Duodenal biopsy", exact: true }).click();
  await page.getByLabel("Gross description", { exact: true }).fill("Synthetic second specimen.");
  await page.getByLabel("Diagnosis", { exact: true }).fill("Synthetic diagnosis B.");
  await page.getByRole("button", { name: /Specimen A/ }).click();
  await expect(page.getByLabel("Gross description", { exact: true })).toHaveValue("Synthetic first specimen.");
  await expect(page.getByLabel("Diagnosis", { exact: true })).toHaveValue("Synthetic diagnosis A.");
  await expect(page.getByLabel("Clinical information", { exact: true })).toHaveValue("Synthetic clinical information.");
  await page.getByRole("button", { name: "Preview report" }).click();
  const preview = page.getByRole("dialog", { name: "Report preview" }).locator("pre");
  await expect(preview).toContainText(/Patient: Synthetic Example[\s\S]*Specimen A[\s\S]*Synthetic first specimen\.[\s\S]*Specimen B[\s\S]*Synthetic second specimen\./);
  await expect(preview).toContainText(/Diagnosis[\s\S]*Specimen A[\s\S]*Synthetic diagnosis A\.[\s\S]*Specimen B[\s\S]*Synthetic diagnosis B\.[\s\S]*Clinical information[\s\S]*Synthetic clinical information\.[\s\S]*Gross description[\s\S]*Microscopic description[\s\S]*Comments/);
});

test("specimen name suggestions require selection and custom names preserve report content", async ({ page }) => {
  await openExample(page);
  const name = page.getByRole("combobox", { name: "Specimen name" });
  const gross = page.getByLabel("Gross description", { exact: true });
  const micro = page.getByLabel("Microscopic description", { exact: true });
  await name.fill("GASTRC BIPOSY");
  const suggestions = page.getByRole("listbox", { name: "Specimen suggestions" });
  await expect(suggestions.getByRole("option").first()).toHaveText("Gastric biopsy");
  await expect(name).toHaveValue("GASTRC BIPOSY");
  await name.press("ArrowDown");
  await name.press("Enter");
  await expect(name).toHaveValue("Gastric biopsy");
  await page.getByRole("button", { name: "Open templates for Microscopic description" }).click();
  const dialog = page.getByRole("dialog", { name: "Reporting templates" });
  await expect(dialog.getByLabel("Applicable template").locator("option")).toHaveCount(2);
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await name.fill("tric bio");
  await expect(suggestions.getByRole("option", { name: "Gastric biopsy", exact: true })).toHaveCount(1);
  await name.press("Escape");
  await expect(name).toHaveValue("tric bio");
  await name.fill("Synthetic custom specimen");
  await page.getByRole("button", { name: "Open templates for Gross description" }).click();
  await expect(dialog).toContainText("No template is associated with this specimen name");
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(gross).toHaveValue("Two tan tissue fragments.");
  await expect(micro).toHaveValue("Antral mucosa with mild chronic inflammation.");
  await page.getByRole("button", { name: "Preview report" }).click();
  await expect(page.getByRole("dialog", { name: "Report preview" }).locator("pre"))
    .toContainText("Specimen name: Synthetic custom specimen");
});

test("generates both formats and protects edits, applies them explicitly, and preserves specimen identity", async ({ page }) => {
  await openExample(page);
  const gross = page.getByLabel("Gross description", { exact: true });
  await page.getByRole("button", { name: "Open templates for Gross description" }).click();
  const dialog = page.getByRole("dialog", { name: "Reporting templates" });
  const text = dialog.getByLabel("Editable generated text");
  await dialog.getByLabel("Tissue identified at gross examination").selectOption({ label: "Tissue identified" });
  await dialog.getByLabel("Fragment count method").selectOption({ label: "Exact" });
  await dialog.getByLabel("Exact fragment count", { exact: true }).fill("2");
  await dialog.getByRole("button", { name: "Add Fragment greatest dimension range" }).click();
  await dialog.getByLabel("Fragment greatest dimension range lower end").fill("1");
  await dialog.getByLabel("Fragment greatest dimension range upper end").fill("3");
  await expect(text).toHaveValue("Two tissue fragments measuring 1–3 mm in greatest dimension.");
  await dialog.getByLabel("Fragment greatest dimension range lower end").fill("1.20");
  await dialog.getByLabel("Fragment greatest dimension range upper end").fill("2.50");
  await expect(text).toHaveValue("Two tissue fragments measuring 1.20–2.50 mm in greatest dimension.");
  await dialog.getByRole("button", { name: "Remove Fragment greatest dimension range" }).click();
  await expect(text).toHaveValue("Two tissue fragments.");
  await dialog.getByLabel("Output format").selectOption("synoptic");
  await expect(text).toHaveValue(/Exact fragment count: 2/);
  await text.fill("Edited synthetic gross text.");
  await dialog.getByLabel("Exact fragment count", { exact: true }).fill("3");
  await expect(text).toHaveValue("Edited synthetic gross text.");
  await expect(dialog.getByRole("button", { name: "Regenerate text" })).toBeEnabled();
  await dialog.getByRole("button", { name: "Regenerate text" }).click();
  await expect(text).toHaveValue(/Exact fragment count: 3/);
  await text.fill("Edited synthetic gross text.");
  await dialog.getByRole("button", { name: "Insert into report" }).click();
  await dialog.getByRole("button", { name: "Cancel insertion" }).click();
  await dialog.getByRole("button", { name: "Insert into report" }).click();
  await dialog.getByRole("button", { name: "Append" }).click();
  await expect(gross).toHaveValue("Two tan tissue fragments.\n\nEdited synthetic gross text.");
  await page.getByRole("button", { name: /Specimen B/ }).click();
  await expect(gross).toHaveValue("Three pale tissue fragments.");
  await page.getByRole("button", { name: /Specimen A/ }).click();
  await expect(gross).toHaveValue(/Edited synthetic gross text/);
  const trigger = page.getByRole("button", { name: "Open templates for Gross description" });
  await trigger.click();
  await expect(dialog.getByLabel("Output format")).toHaveValue("synoptic");
  await expect(dialog.getByLabel("Exact fragment count", { exact: true })).toHaveValue("3");
  await expect(text).toHaveValue("Edited synthetic gross text.");
  await dialog.getByLabel("Exact fragment count", { exact: true }).fill("4");
  await expect(dialog.getByRole("button", { name: "Update template" })).toBeDisabled();
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await trigger.click();
  await expect(dialog.getByLabel("Exact fragment count", { exact: true })).toHaveValue("3");
  await dialog.getByLabel("Exact fragment count", { exact: true }).fill("4");
  await dialog.getByRole("button", { name: "Add Fragment greatest dimension range" }).click();
  await dialog.getByLabel("Fragment greatest dimension range lower end").fill("1");
  await dialog.getByLabel("Fragment greatest dimension range upper end").fill("3");
  await dialog.getByRole("button", { name: "Regenerate text" }).click();
  await dialog.getByRole("button", { name: "Update template" }).click();
  await expect(gross).toHaveValue(/Two tan tissue fragments\.[\s\S]*Exact fragment count: 4/);
  await expect(gross).not.toHaveValue(/Edited synthetic gross text/);
  await trigger.click();
  await expect(dialog.getByLabel("Fragment greatest dimension range upper end")).toHaveValue("3");
  await dialog.getByRole("button", { name: "Remove Fragment greatest dimension range" }).click();
  await dialog.getByRole("button", { name: "Update template" }).click();
  await expect(gross).not.toHaveValue(/dimension range/i);
});

test("protects manual edits and never silently restores a deleted contribution", async ({ page, context }) => {
  await openExample(page);
  const gross = page.getByLabel("Gross description", { exact: true });
  const trigger = page.getByRole("button", { name: "Open templates for Gross description" });
  const dialog = page.getByRole("dialog", { name: "Reporting templates" });
  await trigger.click();
  await dialog.getByLabel("Tissue identified at gross examination").selectOption({ label: "Tissue identified" });
  await dialog.getByLabel("Fragment count method").selectOption({ label: "Exact" });
  await dialog.getByLabel("Exact fragment count", { exact: true }).fill("2");
  await dialog.getByRole("button", { name: "Insert into report" }).click();
  await dialog.getByRole("button", { name: "Replace", exact: true }).click();
  await expect(gross).toHaveValue("Two tissue fragments.");
  await gross.press("Home");
  await page.keyboard.type("X");
  await expect(gross).toHaveValue("XTwo tissue fragments.");
  await page.keyboard.press("Control+z");
  await expect(gross).toHaveValue("Two tissue fragments.");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await gross.press("Control+a");
  await gross.press("Control+c");
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe("Two tissue fragments.");
  await page.evaluate(() => navigator.clipboard.writeText("Synthetic manual prefix. "));
  await gross.press("Home");
  await gross.press("Control+v");
  await expect(gross).toHaveValue("Synthetic manual prefix. Two tissue fragments.");
  await trigger.click();
  await dialog.getByLabel("Exact fragment count", { exact: true }).fill("4");
  await dialog.getByRole("button", { name: "Update template" }).click();
  await expect(gross).toHaveValue("Synthetic manual prefix. Four tissue fragments.");
  await gross.fill("Synthetic manually edited observation.");
  await trigger.click();
  await dialog.getByLabel("Exact fragment count", { exact: true }).fill("3");
  await dialog.getByRole("button", { name: "Update template" }).click();
  await expect(dialog.getByRole("button", { name: "Apply to selection" })).toBeDisabled();
  await dialog.getByRole("button", { name: "Cancel update" }).click();
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(gross).toHaveValue("Synthetic manually edited observation.");
  await trigger.click();
  await expect(dialog.getByLabel("Exact fragment count", { exact: true })).toHaveValue("4");
  await dialog.getByLabel("Exact fragment count", { exact: true }).fill("3");
  await dialog.getByRole("button", { name: "Update template" }).click();
  const reportText = dialog.getByLabel("Current report text");
  await reportText.click();
  await reportText.press("Control+a");
  await dialog.getByRole("button", { name: "Apply to selection" }).click();
  await expect(gross).toHaveValue("Three tissue fragments.");
  await gross.press("Control+a");
  await gross.press("Backspace");
  await trigger.click();
  await expect(dialog.getByText("The previous contribution was removed.", { exact: false })).toBeVisible();
  await expect(dialog.getByLabel("Exact fragment count", { exact: true })).toHaveValue("3");
  await dialog.getByRole("button", { name: "Update template" }).click();
  await expect(dialog.getByRole("button", { name: "Apply to selection" })).toBeDisabled();
  await dialog.getByRole("button", { name: "Cancel update" }).click();
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(gross).toHaveValue("");
});

test("isolates reported templates by specimen, section and template ID", async ({ page }) => {
  await openExample(page);
  const dialog = page.getByRole("dialog", { name: "Reporting templates" });
  const clinical = page.getByLabel("Clinical information", { exact: true });
  const clinicalTrigger = page.getByRole("button", { name: "Open templates for Clinical information" });
  const indication = dialog.getByLabel("Clinical indication", { exact: true });
  for (const identifier of ["A", "B"]) {
    await page.getByRole("button", { name: new RegExp(`Specimen ${identifier}`) }).click();
    await clinicalTrigger.click();
    await dialog.getByRole("button", { name: "Add Clinical indication" }).click();
    await indication.fill(`Synthetic history ${identifier}`);
    await dialog.getByRole("button", { name: "Insert into report" }).click();
    if (identifier === "B") await expect(dialog.getByRole("button", { name: "Replace", exact: true })).toBeDisabled();
    await dialog.getByRole("button", { name: "Append" }).click();
  }
  await page.getByRole("button", { name: /Specimen A/ }).click();
  await clinicalTrigger.click();
  await expect(indication).toHaveValue("Synthetic history A");
  await indication.fill("Synthetic revised history A");
  await dialog.getByRole("button", { name: "Update template" }).click();
  await expect(clinical).toHaveValue(/Synthetic revised history A[\s\S]*Synthetic history B/);

  const microTrigger = page.getByRole("button", { name: "Open templates for Microscopic description" });
  const micro = page.getByLabel("Microscopic description", { exact: true });
  const template = dialog.getByLabel("Applicable template");
  await microTrigger.click();
  await template.selectOption("g085_gastric_biopsy_microscopic");
  await dialog.getByRole("button", { name: "Add Chronic inflammation status" }).click();
  await dialog.getByLabel("Chronic inflammation status", { exact: true }).selectOption({ label: "Cannot assess" });
  await dialog.getByRole("button", { name: "Insert into report" }).click();
  await dialog.getByRole("button", { name: "Append" }).click();
  await microTrigger.click();
  await template.selectOption("g085_general_mucosal_biopsy_microscopic");
  await dialog.getByRole("button", { name: "Add Histological findings" }).click();
  await dialog.getByLabel("Histological findings", { exact: true }).fill("Synthetic general observation");
  await dialog.getByRole("button", { name: "Insert into report" }).click();
  await dialog.getByRole("button", { name: "Append" }).click();
  const text = await micro.inputValue();
  const name = page.getByRole("combobox", { name: "Specimen name" });
  await name.fill("Synthetic custom specimen");
  await microTrigger.click();
  await expect(dialog).toContainText("No template is associated");
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(micro).toHaveValue(text);
  await name.fill("Gastric antrum biopsy");
  await page.getByRole("option", { name: "Gastric antrum biopsy", exact: true }).click();
  await microTrigger.click();
  await expect(template).toHaveValue("g085_general_mucosal_biopsy_microscopic");
  await template.selectOption("g085_gastric_biopsy_microscopic");
  await expect(dialog.getByLabel("Chronic inflammation status", { exact: true }).locator("option:checked"))
    .toHaveText("Cannot assess");
  await dialog.getByLabel("Chronic inflammation status", { exact: true }).selectOption({ label: "Absent" });
  await dialog.getByRole("button", { name: "Update template" }).click();
  await expect(micro).toHaveValue(/No chronic inflammation identified\.[\s\S]*Synthetic general observation/);
});

test("renders conditional elements and Escape leaves existing report text unchanged", async ({ page }) => {
  await openExample(page);
  const trigger = page.getByRole("button", { name: "Open templates for Microscopic description" });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Reporting templates" });
  await dialog.getByLabel("Applicable template").selectOption("g085_gastric_biopsy_microscopic");
  await dialog.getByRole("button", { name: "Add Chronic inflammation status" }).click();
  await expect(dialog.getByRole("button", { name: "Add Chronic inflammation details" })).toHaveCount(0);
  await dialog.getByLabel("Chronic inflammation status", { exact: true }).selectOption({ label: "Present" });
  await dialog.getByRole("button", { name: "Add Chronic inflammation details" }).click();
  await dialog.getByLabel("Chronic inflammation details", { exact: true }).fill("Synthetic observation.");
  await expect(dialog.getByLabel("Editable generated text")).toHaveValue(
    "Chronic inflammation: Present. Details: Synthetic observation.",
  );
  await dialog.getByLabel("Chronic inflammation status", { exact: true }).selectOption({ label: "Cannot assess" });
  await expect(dialog.getByLabel("Chronic inflammation details", { exact: true })).toHaveCount(0);
  await expect(dialog.getByLabel("Editable generated text")).toHaveValue("Chronic inflammation: Cannot assess.");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(page.getByLabel("Microscopic description", { exact: true }))
    .toHaveValue("Antral mucosa with mild chronic inflammation.");
});

test("warns before replacing an unsaved draft and exposes the read-only library", async ({ page }) => {
  await openExample(page);
  await page.getByLabel("Comments", { exact: true }).fill("Synthetic unsaved change.");
  await page.getByRole("button", { name: "Templates", exact: true }).click();
  const library = page.getByRole("dialog", { name: "Template library" });
  await expect(library.getByText("General gastrointestinal mucosal biopsy - gross description", { exact: true })).toBeVisible();
  await library.getByRole("button", { name: "Close library" }).click();
  await page.getByRole("button", { name: "New report" }).click();
  const creation = page.getByRole("dialog", { name: "New report" });
  await creation.getByLabel("Patient identifier").fill("SYN-NEXT");
  await creation.getByLabel("Case identifier or accession number").fill("SYN-CASE-NEXT");
  await creation.getByLabel("Initial specimen identifier").fill("A");
  page.once("dialog", dialog => { expect(dialog.message()).toMatch(/Discard the current unsaved draft/); return dialog.dismiss(); });
  await creation.getByRole("button", { name: "Create", exact: true }).click();
  await creation.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByLabel("Comments", { exact: true })).toHaveValue("Synthetic unsaved change.");
});

test("supports free text and other/specify before replacing a section", async ({ page }) => {
  await openExample(page);
  await page.getByRole("button", { name: /Specimen B/ }).click();
  await page.getByRole("button", { name: "Open templates for Gross description" }).click();
  const dialog = page.getByRole("dialog", { name: "Reporting templates" });
  await dialog.getByLabel("Tissue identified at gross examination").selectOption({ label: "Tissue identified" });
  await dialog.getByLabel("Fragment count method").selectOption({ label: "Exact" });
  await dialog.getByLabel("Exact fragment count").fill("1");
  await dialog.getByRole("button", { name: "Add Biopsy attachment" }).click();
  await dialog.getByLabel("Biopsy attachment", { exact: true }).selectOption({ label: "Other (specify)" });
  await dialog.getByLabel("Specify other biopsy attachment").fill("Synthetic support");
  await dialog.getByRole("button", { name: "Add Gross reporting limitation" }).click();
  await dialog.getByLabel("Gross reporting limitation", { exact: true }).fill("Synthetic observation.");
  const expected = /One tissue fragment.*Biopsy attachment: Synthetic support.*Synthetic observation/;
  await expect(dialog.getByLabel("Editable generated text")).toHaveValue(expected);
  await dialog.getByRole("button", { name: "Insert into report" }).click();
  await expect(dialog.getByRole("button", { name: "Cancel insertion" })).toBeFocused();
  await dialog.getByRole("button", { name: "Replace", exact: true }).click();
  await expect(page.getByLabel("Gross description", { exact: true })).toHaveValue(expected);
  await page.getByRole("button", { name: /Specimen A/ }).click();
  await expect(page.getByLabel("Gross description", { exact: true })).toHaveValue("Two tan tissue fragments.");
});

test("combines selected gastric observations in the template dialog", async ({ page }) => {
  await openExample(page);
  await page.getByRole("button", { name: "Open templates for Microscopic description" }).click();
  const dialog = page.getByRole("dialog", { name: "Reporting templates" });
  await dialog.getByLabel("Applicable template").selectOption("g085_gastric_biopsy_microscopic");
  await dialog.getByRole("button", { name: "Add Mucosal type", exact: true }).click();
  await dialog.getByRole("checkbox", { name: "Antral", exact: true }).check();
  for (const [field, value] of [
    ["Chronic inflammation status", "Present"], ["Activity status", "Absent"],
    ["Intestinal metaplasia status", "Absent"], ["H. pylori", "Not identified"],
  ]) {
    await dialog.getByRole("button", { name: `Add ${field}`, exact: true }).click();
    await dialog.getByLabel(field, { exact: true }).selectOption({ label: value });
  }
  const text = "Antral mucosa with chronic inflammation and no activity. "
    + "No intestinal metaplasia identified. H. pylori not identified.";
  await expect(dialog.getByLabel("Editable generated text")).toHaveValue(text);
  await dialog.getByRole("button", { name: "Insert into report" }).click();
  await dialog.getByRole("button", { name: "Replace", exact: true }).click();
  await expect(page.getByLabel("Microscopic description", { exact: true })).toHaveValue(text);
});

test("combines selected polyp architecture and grade without generating a diagnosis", async ({ page }) => {
  await openExample(page);
  await page.getByRole("combobox", { name: "Specimen name" }).fill("Gastrointestinal polyp");
  await page.getByRole("option", { name: "Gastrointestinal polyp", exact: true }).click();
  await page.getByRole("button", { name: "Open templates for Microscopic description" }).click();
  const dialog = page.getByRole("dialog", { name: "Reporting templates" });
  await dialog.getByLabel("Applicable template").selectOption("g085_gastrointestinal_polyp_microscopic");
  for (const [field, value] of [
    ["Architectural type", "Tubular"], ["Dysplasia", "Low grade"], ["Invasive carcinoma status", "Absent"],
  ]) {
    await dialog.getByRole("button", { name: `Add ${field}`, exact: true }).click();
    await dialog.getByLabel(field, { exact: true }).selectOption({ label: value });
  }
  const text = "Tubular architecture with low-grade dysplasia. No invasive carcinoma identified.";
  await expect(dialog.getByLabel("Editable generated text")).toHaveValue(text);
  await dialog.getByRole("button", { name: "Insert into report" }).click();
  await dialog.getByRole("button", { name: "Replace", exact: true }).click();
  await expect(page.getByLabel("Microscopic description", { exact: true })).toHaveValue(text);
  await expect(page.getByLabel("Diagnosis", { exact: true })).toHaveValue("Mild chronic gastritis.");
});
