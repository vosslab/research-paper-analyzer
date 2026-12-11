import { expect, test } from "@playwright/test";

import { makeImageOnlyPdf, makePaperPdf } from "./pdf_fixture";

test("summarizes a local PDF, keeps supporting evidence closed, and replaces the report", async ({
  page,
  baseURL,
}) => {
  let holdCatalog = true;
  let releaseCatalog: (() => void) | undefined;
  let catalogRequestedResolve: (() => void) | undefined;
  const catalogRequested = new Promise<void>((resolve) => {
    catalogRequestedResolve = resolve;
  });
  await page.goto("/");
  const origin = new URL(baseURL ?? page.url()).origin;
  const catalogUrl = new URL("journal_metrics.json", origin).toString();
  let catalogRequests = 0;
  await page.route(catalogUrl, async (route) => {
    catalogRequests += 1;
    if (holdCatalog) {
      catalogRequestedResolve?.();
      await new Promise<void>((resolve) => {
        releaseCatalog = resolve;
      });
    }
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        citationSource: "OpenAlex",
        snapshotDate: "2026-10-14",
        citationYear: 2025,
        journals: [
          {
            id: "S123",
            title: "Mycology",
            issns: [],
            value: 4.25,
          },
        ],
      }),
    });
  });
  const externalRequests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).origin !== origin) {
      externalRequests.push(request.url());
    }
  });

  const input = page.getByLabel("Research-paper PDF");
  await input.setInputFiles({
    name: "first-paper.pdf",
    mimeType: "application/pdf",
    buffer: makePaperPdf(
      "First synthetic research paper",
      "Figure 1",
      false,
      "Mycology 3 (2026) 5-16 doi: 10.1234/browser.2026.001",
    ),
  });
  await page.getByRole("button", { name: "Analyze PDF" }).click();

  const report = page.getByTestId("paper-report");
  await catalogRequested;
  await expect(report).toBeVisible();
  await expect(page.locator("#analysis-status")).toHaveText(
    "Analysis complete. This PDF stayed in your browser.",
  );
  await expect(
    report.getByRole("heading", { name: "First synthetic research paper" }),
  ).toBeVisible();
  await expect(report).toContainText("Journal not detected | Year not detected");
  await expect(page.locator("#analysis-status")).toHaveAttribute("data-catalog-pending", "");
  const articleType = report.getByLabel(/^Article type:/);
  await expect(articleType).toContainText("Research candidate");
  await expect(articleType).toContainText("Methods + Results");
  await expect(articleType).toHaveAttribute("data-article-type", "Likely research article");
  await expect(report.getByLabel("Pages: 1")).toBeVisible();
  await expect(report.getByLabel("Main figures: 1")).toBeVisible();
  await expect(report.getByLabel("Main tables: 1")).toBeVisible();
  const sectionChart = report.getByRole("region", { name: "Section sizes" });
  await expect(sectionChart).toBeVisible();
  await expect(report).toContainText("METHODS");
  await expect(sectionChart.locator(".section-page").first()).toHaveText("p. 1");
  const prompt = report.getByRole("complementary");
  await expect(prompt).toContainText("Figure 1 / PDF p. 1");
  await expect(prompt).toContainText("Check the methods on PDF p. 1");
  await expect(sectionChart).not.toContainText("Measurement procedures");
  await expect(sectionChart).toContainText("References:");
  await expect(sectionChart.getByRole("list")).not.toContainText("REFERENCES");
  const authorSummary = report.getByLabel("Authors and locations");
  await expect(authorSummary).toContainText("Corresponding author: Ada Lovelace");
  await expect(authorSummary).toContainText("Corresponding author location: Canada");
  await expect(authorSummary).not.toContainText("Affiliation countries:");

  const details = report.locator("details");
  await expect(details).not.toHaveAttribute("open", "");
  const summary = details.getByText("Show details", { exact: true });
  await summary.focus();
  await page.keyboard.press("Space");
  await expect(details).toHaveAttribute("open", "");
  await expect(details.getByText("Measurement procedures, page 1")).toBeVisible();
  await expect(details).toContainText("Figure 1, page 1");
  await expect(details).toContainText("Affiliation countries: Canada (North America)");
  await expect(
    details.getByRole("link", { name: /Check citation in PubMed \(DOI:/ }),
  ).toHaveAttribute("href", /pubmed\.ncbi\.nlm\.nih\.gov/);
  await expect(summary).toBeFocused();
  holdCatalog = false;
  if (releaseCatalog === undefined) {
    throw new Error("The journal metric request was not held.");
  }
  releaseCatalog();
  await expect(report).toContainText("Mycology | 2026");
  await expect(report.getByTestId("journal-metric")).toHaveText("2-year citedness 4.25 (2025)");
  await expect(report.getByTestId("journal-metric-source")).toContainText(
    "OpenAlex journal metric source (snapshot: 2026-10-14)",
  );
  await expect(details).toHaveAttribute("open", "");
  await expect(summary).toBeFocused();
  await expect(page.locator("#analysis-status")).not.toHaveAttribute("data-catalog-pending", "");
  expect(externalRequests).toEqual([]);

  await input.setInputFiles({
    name: "replacement-paper.pdf",
    mimeType: "application/pdf",
    buffer: makePaperPdf("Replacement synthetic research paper", "Figure 9"),
  });
  await page.getByRole("button", { name: "Analyze PDF" }).click();
  await expect(
    report.getByRole("heading", { name: "Replacement synthetic research paper" }),
  ).toBeVisible();
  await expect(report).not.toContainText("First synthetic research paper");
  await expect(report.getByLabel(/^Article type:/)).toHaveAttribute(
    "data-article-type",
    "Research article",
  );
  await expect(report).toContainText("Journal of Browser Biology | 2026");
  expect(catalogRequests).toBe(1);
});

test("keeps a replacement PDF report when the optional catalog request fails", async ({ page }) => {
  await page.goto("/");
  const origin = new URL(page.url()).origin;
  let releaseCatalog: (() => void) | undefined;
  await page.route(new URL("journal_metrics.json", origin).toString(), async (route) => {
    await new Promise<void>((resolve) => {
      releaseCatalog = resolve;
    });
    await route.fulfill({ status: 404 });
  });
  const input = page.getByLabel("Research-paper PDF");
  const report = page.getByTestId("paper-report");
  const submit = page.getByRole("button", { name: "Analyze PDF" });
  await input.setInputFiles({
    name: "first-paper.pdf",
    mimeType: "application/pdf",
    buffer: makePaperPdf("First synthetic research paper"),
  });
  await submit.click();
  await expect(
    report.getByRole("heading", { name: "First synthetic research paper" }),
  ).toBeVisible();
  await input.setInputFiles({
    name: "replacement-paper.pdf",
    mimeType: "application/pdf",
    buffer: makePaperPdf("Replacement synthetic research paper"),
  });
  await submit.click();
  await expect(
    report.getByRole("heading", { name: "Replacement synthetic research paper" }),
  ).toBeVisible();
  await expect(page.locator("#analysis-status")).toHaveAttribute("data-catalog-pending", "");
  if (releaseCatalog === undefined) {
    throw new Error("The journal catalog request was not held.");
  }
  releaseCatalog();

  await expect(page.locator("#analysis-status")).not.toHaveAttribute("data-catalog-pending", "");
  await expect(
    report.getByRole("heading", { name: "Replacement synthetic research paper" }),
  ).toBeVisible();
  await expect(report).toContainText("Journal of Browser Biology | 2026");
  await expect(report.getByTestId("journal-metric")).toBeEmpty();
});

test("reports the PDF page count when an image-only scan has no selectable text", async ({
  page,
}) => {
  await page.goto("/");
  const input = page.getByLabel("Research-paper PDF");
  await input.setInputFiles({
    name: "image-only.pdf",
    mimeType: "application/pdf",
    buffer: makeImageOnlyPdf(),
  });
  await page.getByRole("button", { name: "Analyze PDF" }).click();

  const report = page.getByTestId("paper-report");
  await expect(report).toBeVisible();
  await expect(report.getByLabel("Pages: 1")).toBeVisible();
  await expect(report).toContainText("Partial: text was not extracted from 1 page.");
  await expect(report.getByLabel(/^Article type:/)).toHaveCount(0);
  await expect(report.getByLabel(/^Main figures:/)).toHaveCount(0);
  await expect(report.getByRole("region", { name: "Section sizes" })).toHaveCount(0);
  await expect(report.getByLabel("Authors and locations")).toHaveCount(0);
  await expect(page.locator("#analysis-status")).toHaveText(
    "No selectable text was found. Showing the PDF page count; choose a text-readable copy for a paper summary.",
  );
});

test("follows the system theme and remembers an explicit choice", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const theme = page.getByRole("combobox", { name: "Theme" });
  const background = (): Promise<string> =>
    page.locator("html").evaluate((root) => getComputedStyle(root).backgroundColor);
  const light = await background();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(background).not.toBe(light);
  const dark = await background();
  await theme.selectOption({ label: "Light" });
  await expect.poll(background).toBe(light);
  await page.reload();
  await expect(theme).toHaveValue("light");
  await expect.poll(background).toBe(light);
  await theme.selectOption({ label: "System" });
  await expect.poll(background).toBe(dark);
  await page.emulateMedia({ colorScheme: "light" });
  await expect.poll(background).toBe(light);
  await theme.selectOption({ label: "Dark" });
  await expect.poll(background).toBe(dark);
});

test("guides a student from a preprint review to a cited source", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Research-paper PDF").setInputFiles({
    name: "review.pdf",
    mimeType: "application/pdf",
    buffer: makePaperPdf(
      "Review Article",
      "Figure 1",
      false,
      "bioRxiv preprint doi: 10.1101/example",
    ),
  });
  await page.getByRole("button", { name: "Analyze PDF" }).click();
  const report = page.getByTestId("paper-report");
  await expect(report).toContainText("This copy is marked as a preprint");
  await expect(report.getByRole("complementary")).toContainText("Trace a claim");
  await report.locator("summary").click();
  await expect(report.locator("details")).toContainText("Preprint notice on PDF page 1");
});
