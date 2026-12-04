import { expect, test } from "@playwright/test";

for (const service of ["Synthetic referral clinic", ""]) {
  test(`new report validates and prints with ${service ? "a custom" : "an empty"} requesting service`, async ({ page }, testInfo) => {
    await page.goto("/");
    await page.getByRole("banner").getByRole("button", { name: "New report" }).click();
    const creation = page.getByRole("dialog", { name: "New report" });
    await creation.getByLabel("Patient identifier").fill("SYN-SERVICE-P");
    await creation.getByLabel("Case identifier or accession number").fill("SYN-SERVICE-CASE");
    await creation.getByLabel("Initial specimen identifier").fill("S1");
    await creation.getByRole("button", { name: "Create", exact: true }).click();
    await page.getByLabel("First name").fill("Synthetic");
    await page.getByLabel("Last name").fill("Referral");
    await page.getByRole("combobox", { name: "Specimen name" }).fill("Synthetic specimen");
    await page.getByLabel("Reporting pathologist").fill("Dr. Example");
    await page.getByLabel("Requesting service").fill(service);
    const validation = page.waitForResponse(response => response.url().endsWith("/api/reports/validate")
      && response.request().method() === "POST");
    await page.getByRole("button", { name: "Preview report" }).click();
    const response = await validation;
    expect(response.status()).toBe(200);
    const snapshot = response.request().postDataJSON();
    expect(snapshot.patient.cases.find((item: { id: string }) => item.id === snapshot.case_id))
      .toMatchObject({ accession_number: "SYN-SERVICE-CASE", requesting_service: service || null });
    const dialog = page.getByRole("dialog", { name: "Report preview" });
    const report = dialog.locator(".report-preview");
    await expect(report.locator("dl > div").filter({ hasText: "Accession number" }))
      .toHaveText("Accession numberSYN-SERVICE-CASE");
    if (service) {
      await expect(report.locator("dl > div").filter({ hasText: "Requesting service" }))
        .toHaveText(`Requesting service${service}`);
    } else {
      await expect(report.getByText("Requesting service", { exact: true })).toHaveCount(0);
    }
    await expect(dialog.getByRole("button", { name: "Print / Save PDF" })).toBeEnabled();
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const pdf = await page.pdf({ path: testInfo.outputPath("requesting-service.pdf"), preferCSSPageSize: true });
    expect(pdf.toString("latin1")).toMatch(/\/Type\s*\/Page\b/);
  });
}

test("A4 preview and PDF share document typography and paginate long findings", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/");
  await page.getByRole("button", { name: "Open synthetic example" }).click();
  await page.getByRole("button", { name: "Actions for specimen B" }).click();
  await page.getByRole("button", { name: "Remove specimen" }).click();
  const removal = page.getByRole("dialog", { name: "Remove specimen" });
  await removal.getByRole("button", { name: "Remove specimen" }).click();
  await page.getByLabel("First name").fill("Synthetic Very Long Forename");
  await page.getByLabel("Last name").fill("Example-Familyname-With-Several-Established-Components");
  await page.getByLabel("Requesting service").fill("Synthetic consultation service");
  await page.getByRole("combobox", { name: "Specimen name" }).fill(
    "Synthetic gastric specimen with a deliberately long descriptive name",
  );
  await page.getByLabel("Collection date").fill("");
  await page.getByLabel("Comments", { exact: true }).fill("");
  const previewButton = page.getByRole("button", { name: "Preview report" });
  const dialog = page.getByRole("dialog", { name: "Report preview" });
  const document = dialog.locator(".report-preview");
  await previewButton.click();
  await expect(document.getByRole("heading", { name: "Surgical Pathology Report" })).toBeVisible();
  await expect(document).toContainText("Example-Familyname-With-Several-Established-Components, Synthetic Very Long Forename");
  await expect(document).toContainText("Requesting service");
  await expect(document).toContainText("Synthetic consultation service");
  await expect(document).toContainText("Draft generation date");
  await expect(document).toContainText("Draft · Unsigned");
  await expect(document).not.toContainText("Collection date");
  await expect(document).not.toContainText("Comment");
  await expect(document).not.toContainText("PathoDesk");
  expect((await document.boundingBox())!.width).toBeCloseTo(210 * 96 / 25.4, 0);
  expect((await document.boundingBox())!.height).toBeGreaterThanOrEqual(1122);
  expect(await dialog.locator(".document-viewport").evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
  await expect(dialog.getByRole("button", { name: "Print / Save PDF" })).toBeEnabled();
  await page.evaluate(() => window.document.fonts.ready.then(() => undefined));
  const single = await page.pdf({ path: testInfo.outputPath("single-specimen.pdf"), preferCSSPageSize: true });
  const countPages = (pdf: Buffer) => [...pdf.toString("latin1").matchAll(/\/Type\s*\/Page\b/g)].length;
  expect(countPages(single)).toBe(1);

  await dialog.getByRole("button", { name: "Back to report" }).click();
  const findings = Array.from({ length: 60 }, (_, index) =>
    `Paragraph ${index + 1} — Synthetic microscopy observation.\n• Fragment α measures 1.5 × 2 mm.\n1. Line breaks are preserved.`,
  ).join("\n\n");
  await page.getByLabel("Microscopic description", { exact: true }).fill(findings);
  await previewButton.click();
  const microscopy = document.locator(".document-section").filter({ hasText: "Microscopic description" });
  expect(await microscopy.locator(".document-clinical-text").textContent()).toBe(findings);
  await page.evaluate(() => window.document.fonts.ready.then(() => undefined));
  const pdf = await page.pdf({ path: testInfo.outputPath("long-report.pdf"), preferCSSPageSize: true });
  const dimensions = [...pdf.toString("latin1").matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)];
  expect(countPages(pdf)).toBeGreaterThan(1);
  expect(dimensions).toHaveLength(countPages(pdf));
  for (const [, width, height] of dimensions) {
    expect(Math.abs(Number(width) - 595.28)).toBeLessThan(1);
    expect(Math.abs(Number(height) - 841.89)).toBeLessThan(1);
  }
});

test("a delayed validation cannot make a replacement draft printable", async ({ page }) => {
  await page.addInitScript(() => {
    const fetch = window.fetch.bind(window);
    let release!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    document.addEventListener("release-superseded-validation", release, { once: true });
    window.fetch = async (input, options) => {
      if (typeof input === "string" && input.endsWith("/reports/validate") &&
          typeof options?.body === "string" && JSON.parse(options.body).comments === "Synthetic superseded draft.") {
        // Simulate a completed response delivered after the caller cancelled.
        const response = await fetch(input, { ...options, signal: undefined });
        await held;
        const payload = await response.text();
        document.body.dataset.supersededValidation = String(response.status);
        return new Response(payload, { status: response.status, headers: response.headers });
      }
      return fetch(input, options);
    };
    window.print = () => {
      document.body.dataset.printedReport = document.querySelector(".report-print .report-preview")?.textContent ?? "";
    };
  });
  await page.route("**/api/reports/validate", async route => {
    const { comments } = route.request().postDataJSON();
    if (comments === "Synthetic rejected draft.") {
      await route.fulfill({ status: 422, json: { detail: "Synthetic validation failure." } });
      return;
    }
    await route.continue();
  });
  await page.goto("/");
  const example = page.getByRole("button", { name: "Open synthetic example" });
  await example.click();
  await page.getByLabel("Comments", { exact: true }).fill("Synthetic superseded draft.");
  const previewButton = page.getByRole("button", { name: "Preview report" });
  const dialog = page.getByRole("dialog", { name: "Report preview" });
  const print = dialog.getByRole("button", { name: "Print / Save PDF" });
  const pendingResponse = page.waitForResponse(item => item.url().endsWith("/api/reports/validate"));
  await previewButton.click();
  expect((await pendingResponse).status()).toBe(200);
  await expect(dialog.getByRole("status")).toContainText("Validating draft");
  await expect(print).toBeDisabled();
  await expect(page.locator(".report-print")).toHaveCount(0);
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("#root")).toBeHidden();
  await page.emulateMedia({ media: "screen" });
  await dialog.getByRole("button", { name: "Back to report" }).click();
  await page.getByRole("banner").getByRole("button", { name: "New report" }).click();
  const creation = page.getByRole("dialog", { name: "New report" });
  await creation.getByLabel("Patient identifier").fill("SYN-PREVIEW-NEW");
  await creation.getByLabel("Case identifier or accession number").fill("SYN-PREVIEW-NEW-CASE");
  await creation.getByLabel("Initial specimen identifier").fill("A");
  page.once("dialog", dialog => dialog.accept());
  await creation.getByRole("button", { name: "Create", exact: true }).click();
  await expect(creation).toHaveCount(0);
  await page.getByLabel("First name").fill("Synthetic replacement");
  await page.getByRole("combobox", { name: "Specimen name" }).fill("Synthetic replacement specimen");
  await page.getByLabel("Reporting pathologist").fill("Dr. Example");
  await page.getByLabel("Comments", { exact: true }).fill("Synthetic current draft.");
  const replacementValidation = page.waitForResponse(item => item.url().endsWith("/api/reports/validate"));
  await previewButton.click();
  const replacement = await replacementValidation;
  expect(replacement.ok(), await replacement.text()).toBe(true);
  await expect(print).toBeEnabled();
  await page.evaluate(() => document.dispatchEvent(new Event("release-superseded-validation")));
  await expect(page.locator("body")).toHaveAttribute("data-superseded-validation", "200");
  await expect(dialog.locator(".report-preview")).toContainText("Synthetic current draft.");
  await print.click();
  await expect(page.locator("body")).toHaveAttribute("data-printed-report", /Synthetic current draft/);
  await expect(page.locator("body")).not.toHaveAttribute("data-printed-report", /Synthetic superseded draft/);
  await dialog.getByRole("button", { name: "Back to report" }).click();
  await page.getByLabel("Comments", { exact: true }).fill("Synthetic rejected draft.");
  await previewButton.click();
  await expect(dialog.getByRole("alert")).toContainText("Synthetic validation failure.");
  await expect(print).toBeDisabled();
  await expect(page.locator(".report-print")).toHaveCount(0);
});
