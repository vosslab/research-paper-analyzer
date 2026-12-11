import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

const BASE_PATH = "/research-paper-analyzer/";
const WORKERS = 3;
const ANALYSIS_TIMEOUT_MS = 90_000;

function usage() {
  return "Usage: node devel/run_paper_corpus.mjs <manifest.txt> <results.json>";
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function nonblankLines(value) {
  const lines = value.split(/\r?\n/);
  return lines.filter((line) => line.trim().length > 0);
}

function integerText(value) {
  if (value === undefined) {
    return null;
  }
  const digits = value.replace(/[^0-9]/g, "");
  if (digits.length === 0) {
    return null;
  }
  return Number.parseInt(digits, 10);
}

function statusForMessage(message) {
  if (/no selectable text/i.test(message)) {
    return "image-only";
  }
  if (/not a readable PDF|password protected|could not be read/i.test(message)) {
    return "unreadable";
  }
  return "error";
}

function elapsedMs(startedAt) {
  return Date.now() - startedAt;
}

function compareText(first, second) {
  if (first === second) return 0;
  return first < second ? -1 : 1;
}

function verifyRun(files, results, externalRequests) {
  if (results.length !== files.length) {
    throw new Error(`Expected ${files.length} results but received ${results.length}.`);
  }
  for (let index = 0; index < files.length; index += 1) {
    const result = results[index];
    if (result?.index !== index + 1 || result.file !== files[index]) {
      throw new Error(`Result ${index + 1} does not match its manifest entry.`);
    }
    if (
      result.status !== "complete" &&
      (typeof result.message !== "string" || result.message.trim() === "")
    ) {
      throw new Error(`Noncomplete result ${index + 1} has no message.`);
    }
  }
  if (externalRequests.size > 0) {
    throw new Error(
      `External requests were attempted: ${[...externalRequests].sort(compareText).join(", ")}`,
    );
  }
}

async function buildAssets(repository) {
  const assets = [
    ["index.html", "text/html"],
    ["style.css", "text/css"],
    ["main.js", "text/javascript"],
    ["pdf.worker.min.mjs", "text/javascript"],
    ["journal_metrics.json", "application/json"],
  ];
  const loadedAssets = await Promise.all(
    assets.map(async ([name, type]) => {
      const data = await readFile(join(repository, "dist", name));
      return [name, { data, type }];
    }),
  );
  return new Map(loadedAssets);
}

async function startServer(assets) {
  const server = createServer((request, response) => {
    const requestPath = request.url?.startsWith(BASE_PATH)
      ? request.url.slice(BASE_PATH.length).split("?")[0] || "index.html"
      : "";
    const asset = assets.get(requestPath);
    if (asset === undefined) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { "Content-Type": asset.type, "Cache-Control": "no-store" });
    response.end(asset.data);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("The local corpus server did not receive a TCP address.");
  }
  return { origin: `http://127.0.0.1:${address.port}`, close: () => server.close() };
}

function summaryFromPage() {
  const report = document.querySelector("#paper-report:not([hidden]) .report");
  const status = document.querySelector("#analysis-status")?.textContent?.trim() ?? "";
  if (report === null) {
    return { report: false, status };
  }
  const text = (selector) => report.querySelector(selector)?.textContent?.trim() ?? null;
  const statisticValues = new Map();
  for (const statistic of report.querySelectorAll(".stat")) {
    const label = statistic.querySelector(".stat-label")?.textContent?.trim();
    const value = statistic.querySelector(".stat-value")?.textContent?.trim();
    if (label !== undefined && label !== "" && value !== undefined && value !== "") {
      statisticValues.set(label, value);
    }
  }
  const articleTypeElement = report.querySelector(".stat[data-article-type]");
  const sections = [...report.querySelectorAll(".section-row")].map((row) => ({
    heading: row.querySelector(".section-label")?.textContent?.trim() ?? "",
    characters: row.querySelector(".section-count")?.textContent?.trim() ?? "",
  }));
  const authorLines = [...report.querySelectorAll('[aria-label="Authors and locations"] p')].map(
    (line) => line.textContent?.trim() ?? "",
  );
  const detailSections = [...report.querySelectorAll(".details-content > section")].map(
    (section) => ({
      heading: section.querySelector("h3")?.textContent?.trim() ?? "",
      entries: [...section.querySelectorAll(":scope > ul > li")].map(
        (entry) => entry.childNodes[0]?.textContent?.trim() ?? "",
      ),
    }),
  );
  const referenceLines = [...report.querySelectorAll(".reference-line")].map(
    (line) => line.textContent?.trim() ?? "",
  );
  const references = referenceLines.find((line) => /^References:/i.test(line));
  const partialLine = referenceLines.find((line) => /^Partial:/i.test(line)) ?? null;
  return {
    report: true,
    status,
    title: text(".citation"),
    journalLine: report.querySelector(".journal-line")?.firstChild?.textContent?.trim() ?? null,
    articleType:
      articleTypeElement?.getAttribute("data-article-type") ??
      statisticValues.get("Article type") ??
      null,
    articleTypeDisplay:
      articleTypeElement?.querySelector(".stat-value")?.textContent?.trim() ??
      statisticValues.get("Article type") ??
      null,
    pages: statisticValues.get("Pages") ?? null,
    figures: statisticValues.get("Main figures") ?? null,
    tables: statisticValues.get("Main tables") ?? null,
    totalCharacters: text(".chart-note"),
    sections,
    references,
    authorLines,
    partialLine,
    detailSections,
    metric: text('[data-testid="journal-metric"]'),
  };
}

function parseJournalLine(value) {
  if (value === null) {
    return { journal: null, year: null };
  }
  const [journalPart, yearPart] = value.split("|").map((part) => part.trim());
  const journal = journalPart === "Journal not detected" || journalPart === "" ? null : journalPart;
  const yearMatch = yearPart?.match(/\b(?:18|19|20)\d{2}\b/);
  const year = yearMatch?.[0] === undefined ? null : Number.parseInt(yearMatch[0], 10);
  return { journal, year };
}

function parseAuthorLine(lines, prefix) {
  const line = lines.find((candidate) => candidate.startsWith(prefix));
  if (line === undefined) {
    return null;
  }
  const value = line.slice(prefix.length).trim();
  return value === "Not detected" || value === "" ? null : value.split(/,\s*/);
}

function parseCaptionCount(value) {
  if (typeof value !== "string") {
    return null;
  }
  if (/^None detected$/i.test(value.trim())) {
    return 0;
  }
  return integerText(value);
}

function parseDisplayLocation(lines) {
  const prefixes = [
    "Corresponding author location:",
    "Most common affiliation country:",
    "Most common affiliation region:",
  ];
  for (const prefix of prefixes) {
    const value = parseAuthorLine(lines, prefix);
    if (value !== null) {
      return { label: prefix.slice(0, -1), value: value.join(", ") };
    }
  }
  return { label: null, value: null };
}

function firstDetailValue(entries, prefix) {
  const value = parseAuthorLine(entries, prefix);
  return value === null ? null : value;
}

function authorNamesFromDetails(entries) {
  const names = [];
  for (const entry of entries) {
    if (!/, author note page \d+$/i.test(entry)) {
      continue;
    }
    const name = entry.split(",")[0]?.trim() ?? "";
    if (name !== "") {
      names.push(name);
    }
  }
  return names;
}

function parseSections(value) {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.map((entry) => {
    const section = entry;
    const heading = typeof section.heading === "string" ? section.heading : "";
    const characters =
      typeof section.characters === "string" ? integerText(section.characters) : null;
    return { heading, characters };
  });
}

function parseTextlessPageCount(value) {
  if (typeof value !== "string") {
    return 0;
  }
  const match = value.match(/text was not extracted from (\d+) page/i);
  const count = match?.[1] === undefined ? 0 : Number.parseInt(match[1], 10);
  return count;
}

function detailEntries(detailSections, heading) {
  if (!Array.isArray(detailSections)) {
    return [];
  }
  const section = detailSections.find((candidate) => candidate?.heading === heading);
  return Array.isArray(section?.entries)
    ? section.entries.filter((entry) => typeof entry === "string")
    : [];
}

function addSectionPages(sections, detailSections) {
  const pageEntries = detailEntries(detailSections, "Sections");
  return sections.map((section) => {
    const escaped = section.heading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = pageEntries
      .map((entry) => entry.match(new RegExp(`^${escaped}, pages? (\\d+)(?:-(\\d+))?$`)))
      .find(Boolean);
    const page = match?.[1] === undefined ? undefined : Number.parseInt(match[1], 10);
    const endPage = match?.[2] === undefined ? undefined : Number.parseInt(match[2], 10);
    return {
      ...section,
      ...(page === undefined ? {} : { page }),
      ...(endPage === undefined ? {} : { endPage }),
    };
  });
}

function resultFromView(index, file, view, pageErrors, elapsed) {
  const report = view.report === true;
  const message =
    typeof view.status === "string" ? view.status : "No analyzer status was returned.";
  if (!report) {
    const status = statusForMessage(message);
    return {
      index,
      file,
      status,
      message,
      title: null,
      journal: null,
      year: null,
      articleType: null,
      pages: null,
      figures: null,
      tables: null,
      totalCharacters: null,
      sections: [],
      referencesCharacters: null,
      correspondingAuthors: null,
      affiliationCountries: null,
      affiliationLocation: null,
      studySites: null,
      textlessPages: null,
      elapsedMs: elapsed,
      pageErrors,
    };
  }
  const journal = parseJournalLine(typeof view.journalLine === "string" ? view.journalLine : null);
  const authorLines = Array.isArray(view.authorLines)
    ? view.authorLines.filter((line) => typeof line === "string")
    : [];
  const textlessPages = parseTextlessPageCount(view.partialLine);
  const sections = addSectionPages(parseSections(view.sections), view.detailSections);
  const affiliationLocation = parseDisplayLocation(authorLines);
  const authorDetailEntries = detailEntries(
    view.detailSections,
    "Corresponding-author notes and locations",
  );
  const detailAffiliationCountries = firstDetailValue(
    authorDetailEntries,
    "Affiliation countries:",
  );
  const authorNotes = authorDetailEntries.filter((entry) => /author note page/i.test(entry));
  const detailedAuthorNames = authorNamesFromDetails(authorDetailEntries);
  const outsideChart = detailEntries(view.detailSections, "Sections").filter((entry) =>
    entry.startsWith("Outside the chart:"),
  );
  const figureCaptions = detailEntries(view.detailSections, "Figures").filter(
    (entry) => !/^No main-article figures detected\.$/i.test(entry),
  );
  const tableCaptions = detailEntries(view.detailSections, "Tables").filter(
    (entry) => !/^No main-article tables detected\.$/i.test(entry),
  );
  const result = {
    index,
    file,
    status:
      textlessPages > 0 && textlessPages === integerText(view.pages)
        ? "image-only"
        : textlessPages > 0
          ? "partial"
          : "complete",
    message,
    title:
      typeof view.title === "string" && view.title !== "Title not detected" ? view.title : null,
    journal: journal.journal,
    year: journal.year,
    articleType: typeof view.articleType === "string" ? view.articleType : null,
    pages: typeof view.pages === "string" ? integerText(view.pages) : null,
    figures: parseCaptionCount(view.figures),
    tables: parseCaptionCount(view.tables),
    totalCharacters:
      typeof view.totalCharacters === "string" ? integerText(view.totalCharacters) : null,
    sections,
    referencesCharacters: typeof view.references === "string" ? integerText(view.references) : null,
    correspondingAuthors:
      detailedAuthorNames.length > 0
        ? detailedAuthorNames
        : (parseAuthorLine(authorLines, "Corresponding author:") ??
          parseAuthorLine(authorLines, "Corresponding authors:")),
    affiliationCountries:
      parseAuthorLine(authorLines, "Affiliation countries:") ?? detailAffiliationCountries,
    affiliationLocation: affiliationLocation.value,
    studySites: parseAuthorLine(authorLines, "Reported study sites:"),
    textlessPages,
    elapsedMs: elapsed,
    pageErrors,
    details: {
      metric: typeof view.metric === "string" && view.metric !== "" ? view.metric : null,
      metricAvailability:
        typeof view.metric === "string" && view.metric !== "" ? "reported" : "unmeasured",
      affiliationLocationLabel: affiliationLocation.label,
      textlessPageMessage: typeof view.partialLine === "string" ? view.partialLine : null,
      authorNotes,
      articleTypeDisplay:
        typeof view.articleTypeDisplay === "string" ? view.articleTypeDisplay : null,
      outsideChart,
      figureCaptions,
      tableCaptions,
    },
  };
  return result;
}

async function analyzeFile(page, file, index, pageErrors) {
  const startedAt = Date.now();
  try {
    await page.locator("#pdf-file").setInputFiles(file);
    await page.getByRole("button", { name: "Analyze PDF" }).click();
    await page.waitForFunction(
      () => {
        const status = document.querySelector("#analysis-status")?.textContent?.trim() ?? "";
        return status.length > 0 && !/^(Reading|Summarizing)\b/.test(status);
      },
      undefined,
      { timeout: ANALYSIS_TIMEOUT_MS },
    );
    const shouldAwaitMetric = await page.evaluate(() => {
      const journal = document.querySelector(".journal-line")?.textContent?.trim() ?? "";
      const metric =
        document.querySelector('[data-testid="journal-metric"]')?.textContent?.trim() ?? "";
      return journal !== "" && !/Journal not detected/i.test(journal) && metric === "";
    });
    if (shouldAwaitMetric) {
      await page
        .waitForFunction(
          () =>
            (document.querySelector('[data-testid="journal-metric"]')?.textContent?.trim() ??
              "") !== "",
          undefined,
          { timeout: 250 },
        )
        .catch(() => undefined);
    }
    const view = await page.evaluate(summaryFromPage);
    return resultFromView(index, file, view, pageErrors, elapsedMs(startedAt));
  } catch (error) {
    const message = error instanceof Error ? error.message.split("\n")[0] : String(error);
    return {
      index,
      file,
      status: "error",
      message,
      title: null,
      journal: null,
      year: null,
      articleType: null,
      pages: null,
      figures: null,
      tables: null,
      totalCharacters: null,
      sections: [],
      referencesCharacters: null,
      correspondingAuthors: null,
      affiliationCountries: null,
      affiliationLocation: null,
      studySites: null,
      textlessPages: null,
      elapsedMs: elapsedMs(startedAt),
      pageErrors,
    };
  }
}

async function main() {
  const [manifestPath, outputPath] = process.argv.slice(2);
  if (manifestPath === undefined || outputPath === undefined || process.argv.length !== 4) {
    throw new Error(usage());
  }
  const repository = process.cwd();
  const manifest = await readFile(manifestPath);
  const files = nonblankLines(manifest.toString("utf8"));
  const assets = await buildAssets(repository);
  const bundle = assets.get("main.js")?.data;
  if (bundle === undefined) {
    throw new Error("The built JavaScript bundle is unavailable.");
  }
  const { chromium } = await import(
    pathToFileURL(join(repository, "node_modules/playwright/index.mjs"))
  );
  const server = await startServer(assets);
  const results = [];
  const externalRequests = new Set();
  const startedAt = Date.now();
  let cursor = 0;
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    await context.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.protocol.startsWith("http") && url.origin !== server.origin) {
        externalRequests.add(url.origin);
        await route.abort();
        return;
      }
      await route.continue();
    });
    context.on("request", (request) => {
      const url = new URL(request.url());
      if (url.protocol.startsWith("http") && url.origin !== server.origin) {
        externalRequests.add(url.origin);
      }
    });
    async function worker() {
      const errors = [];
      async function openAnalysisPage() {
        const newPage = await context.newPage();
        newPage.on("pageerror", (error) => errors.push(String(error)));
        await newPage.goto(`${server.origin}${BASE_PATH}`);
        return newPage;
      }
      let page = await openAnalysisPage();
      for (;;) {
        const position = cursor;
        cursor += 1;
        const file = files[position];
        if (file === undefined) {
          break;
        }
        const startErrors = errors.length;
        try {
          await stat(file);
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          results.push({
            index: position + 1,
            file,
            status: "error",
            message,
            title: null,
            journal: null,
            year: null,
            articleType: null,
            pages: null,
            figures: null,
            tables: null,
            totalCharacters: null,
            sections: [],
            referencesCharacters: null,
            correspondingAuthors: null,
            affiliationCountries: null,
            affiliationLocation: null,
            studySites: null,
            textlessPages: null,
            elapsedMs: 0,
            pageErrors: [],
          });
          continue;
        }
        const result = await analyzeFile(page, file, position + 1, []);
        result.pageErrors = errors.slice(startErrors);
        results.push(result);
        if (position % 25 === 24 || position + 1 === files.length) {
          process.stdout.write(`Completed ${position + 1}/${files.length}\n`);
        }
        if (result.status === "error" || result.status === "unreadable") {
          try {
            await page.goto(`${server.origin}${BASE_PATH}`);
          } catch (error) {
            result.pageErrors.push(`Recovery reload failed: ${String(error)}`);
            await page.close().catch(() => undefined);
            page = await openAnalysisPage();
          }
        }
      }
      await page.close();
    }
    await Promise.all(Array.from({ length: WORKERS }, worker));
  } finally {
    await browser.close();
    server.close();
  }
  results.sort((first, second) => Number(first.index) - Number(second.index));
  verifyRun(files, results, externalRequests);
  const report = {
    generatedAt: new Date().toISOString(),
    manifestSha256: sha256(manifest),
    bundleSha256: sha256(bundle),
    elapsedMs: elapsedMs(startedAt),
    externalRequests: [...externalRequests].sort(compareText),
    results,
  };
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, `${JSON.stringify(report, null, 2)}\n`);
  process.stdout.write(
    `Completed ${results.length}/${files.length}; results saved to ${outputPath}\n`,
  );
}

await main();
