import { expect, test } from "@playwright/test";

import { makePaperPdf } from "./pdf_fixture";

test("summarizes a local PDF, keeps supporting evidence closed, and replaces the report", async ({
  page,
  baseURL,
}) => {
  await page.goto("/");
  const origin = new URL(baseURL ?? page.url()).origin;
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
    buffer: makePaperPdf("First synthetic research paper"),
  });
  await page.getByRole("button", { name: "Analyze PDF" }).click();

  const report = page.getByTestId("paper-report");
  await expect(report).toBeVisible();
  await expect(page.locator("#analysis-status")).toHaveText(
    "Analysis complete. This PDF stayed in your browser.",
  );
  await expect(
    report.getByRole("heading", { name: "First synthetic research paper" }),
  ).toBeVisible();
  await expect(report).toContainText("Journal of Browser Biology | 2026");
  await expect(report.getByLabel(/^Article type:/)).toBeVisible();
  await expect(report.getByLabel("Pages: 1")).toBeVisible();
  await expect(report.getByLabel("Main figures: 1")).toBeVisible();
  await expect(report.getByLabel("Main tables: 1")).toBeVisible();
  const sectionChart = report.getByRole("region", { name: "Section sizes" });
  await expect(sectionChart).toBeVisible();
  await expect(report).toContainText("METHODS");
  await expect(sectionChart).toContainText("References:");
  await expect(sectionChart.getByRole("list")).not.toContainText("REFERENCES");

  const details = report.locator("details");
  await expect(details).not.toHaveAttribute("open", "");
  const summary = details.getByText("Show details", { exact: true });
  await summary.focus();
  await page.keyboard.press("Space");
  await expect(details).toHaveAttribute("open", "");
  await expect(details).toContainText("Figure 1, page 1");
  await expect(
    details.getByRole("link", { name: /Check citation in PubMed \(DOI:/ }),
  ).toHaveAttribute("href", /pubmed\.ncbi\.nlm\.nih\.gov/);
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
});
