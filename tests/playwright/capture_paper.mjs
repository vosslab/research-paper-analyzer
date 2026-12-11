import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";

const [url, pdf, outputDirectory] = process.argv.slice(2);
if (url === undefined || pdf === undefined || outputDirectory === undefined) {
  throw new Error("Usage: node tests/playwright/capture_paper.mjs <local-url> <pdf> <output-dir>");
}

await mkdir(outputDirectory, { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(url);
  await page.getByLabel("Research-paper PDF").setInputFiles(pdf);
  await page.getByRole("button", { name: "Analyze PDF" }).click();

  const report = page.getByTestId("paper-report");
  await report.getByRole("region", { name: "Section sizes" }).waitFor();
  await page.screenshot({ path: join(outputDirectory, "paper_summary.png") });

  await report.getByText("Show details", { exact: true }).click();
  await report.locator("details").screenshot({ path: join(outputDirectory, "paper_details.png") });
} finally {
  await browser.close();
}
