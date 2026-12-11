import { isMethodsHeading, isResultsHeading } from "./paper_sections.js";
import type { JournalMetric } from "./journal_metrics.js";
import type { PageReference, PaperReport, Section } from "./paper_report.js";

export function renderReport(
  container: HTMLElement,
  report: PaperReport,
  metric?: JournalMetric,
): void {
  container.replaceChildren(createReport(report, metric));
}

function createReport(report: PaperReport, metric?: JournalMetric): HTMLElement {
  const reportElement = createElement("article", "report");
  reportElement.dataset.testid = "paper-report";
  if (isImageOnlyReport(report)) {
    reportElement.append(createImageOnlySummary(report));
    return reportElement;
  }
  reportElement.append(
    createCitation(report, metric),
    createStats(report),
    createSectionChart(report),
    createAuthorLines(report),
    createPrompt(report),
    createDetails(report, metric),
  );
  return reportElement;
}

function isImageOnlyReport(report: PaperReport): boolean {
  return report.textlessPages.length === report.pageCount;
}

function createImageOnlySummary(report: PaperReport): HTMLElement {
  const summary = createElement("section", "section-chart");
  summary.setAttribute("aria-label", "PDF scan summary");
  summary.append(
    createTextElement("h2", "", "No selectable text detected"),
    createStat("Pages", report.pageCount.toString()),
    createTextElement(
      "p",
      "reference-line",
      `Partial: text was not extracted from ${report.textlessPages.length} page${pluralSuffix(report.textlessPages.length)}. A text-readable copy is needed for a paper summary.`,
    ),
  );
  return summary;
}

function createCitation(report: PaperReport, metric?: JournalMetric): HTMLElement {
  const citation = createElement("header");
  const title = report.title ?? "Title not detected";
  const titleElement = createTextElement("h2", "citation", title);
  titleElement.id = "paper-summary-title";
  citation.append(titleElement);

  const journalLine = createElement("p", "journal-line");
  const journal = report.journal ?? "Journal not detected";
  const year = report.year?.toString() ?? "Year not detected";
  journalLine.append(`${journal} | ${year}`);
  journalLine.append(" ", createMetricSlot(metric));
  citation.append(journalLine);
  if (report.preprintEvidence !== undefined) {
    citation.append(
      createTextElement(
        "p",
        "preprint-note",
        "This copy is marked as a preprint. Check for a peer-reviewed version before choosing it.",
      ),
    );
  }
  return citation;
}

export function renderJournalMetric(container: HTMLElement, metric: JournalMetric): void {
  for (const metricSlot of container.querySelectorAll<HTMLElement>(
    '[data-testid="journal-metric"]',
  )) {
    metricSlot.replaceChildren(createMetric(metric));
  }
  for (const sourceSlot of container.querySelectorAll<HTMLElement>(
    '[data-testid="journal-metric-source"]',
  )) {
    sourceSlot.hidden = false;
    sourceSlot.replaceChildren(createMetricSource(metric));
  }
}

function createMetricSlot(metric?: JournalMetric): HTMLElement {
  const metricSlot = createElement("span");
  metricSlot.dataset.testid = "journal-metric";
  if (metric !== undefined) {
    metricSlot.append(createMetric(metric));
  }
  return metricSlot;
}

function createMetric(metric: JournalMetric): HTMLElement {
  const metricElement = createElement("span", "metric");
  const source = document.createElement("a");
  source.href = metric.url;
  source.target = "_blank";
  source.rel = "noreferrer";
  source.textContent = `2-year citedness ${formatDecimal(metric.value)} (${metric.year})`;
  metricElement.append(source);
  return metricElement;
}

function createStats(report: PaperReport): HTMLElement {
  const stats = createElement("section", "stats");
  stats.setAttribute("aria-label", "Paper statistics");
  const figures = formatCaptionCount(report.figures.length, report.textlessPages.length > 0);
  const tables = formatCaptionCount(report.tables.length, report.textlessPages.length > 0);
  stats.append(
    createArticleTypeStat(report),
    createStat("Pages", report.pageCount.toString()),
    createStat("Main figures", figures),
    createStat("Main tables", tables),
  );
  return stats;
}

function createArticleTypeStat(report: PaperReport): HTMLElement {
  const inferred = report.articleType === "Likely research article";
  const label = report.articleTypeEvidence?.label ?? "Other";
  const value = inferred
    ? "Research candidate"
    : report.articleType === "Other"
      ? /^this chapter/i.test(label)
        ? "Book chapter"
        : label
      : report.articleType;
  const stat = createElement("div", "stat");
  stat.dataset.articleType = report.articleType;
  stat.setAttribute("aria-label", `Article type: ${value}`);
  stat.append(
    createTextElement("span", "stat-label", "Article type"),
    createTextElement("span", "stat-value", value),
  );
  if (inferred) {
    stat.append(createTextElement("span", "detail-muted", "Methods + Results"));
  }
  return stat;
}

function createStat(label: string, value: string): HTMLElement {
  const stat = createElement("div", "stat");
  stat.setAttribute("aria-label", `${label}: ${value}`);
  stat.append(
    createTextElement("span", "stat-label", label),
    createTextElement("span", "stat-value", value),
  );
  return stat;
}

function createSectionChart(report: PaperReport): HTMLElement {
  const chart = createElement("section", "section-chart");
  chart.setAttribute("aria-labelledby", "section-chart-title");
  const chartHeading = createElement("div", "chart-heading");
  const title = document.createElement("h2");
  title.id = "section-chart-title";
  title.textContent = "Section sizes";
  const total = createTextElement(
    "p",
    "chart-note",
    `${formatNumber(report.totalCharacters)} extracted characters`,
  );
  chartHeading.append(title, total);
  chart.append(chartHeading);

  const chartedSections = report.sections;
  if (chartedSections.length === 0) {
    chart.append(createTextElement("p", "detail-muted", "Sections were not detected."));
  } else {
    const totalSectionCharacters = sumCharacters(chartedSections);
    const sectionList = createElement("ul", "section-list");
    for (const section of chartedSections) {
      sectionList.append(createSectionRow(section, totalSectionCharacters));
    }
    chart.append(sectionList);
  }

  if (report.references !== undefined) {
    const inferred = report.references.heading === "References (inferred)";
    chart.append(
      createTextElement(
        "p",
        "reference-line",
        `References: ${formatNumber(report.references.characters)} characters${
          inferred ? " (inferred boundary)" : ""
        }`,
      ),
    );
  }
  if (report.textlessPages.length > 0) {
    chart.append(
      createTextElement(
        "p",
        "reference-line",
        `Partial: text was not extracted from ${report.textlessPages.length} page${pluralSuffix(report.textlessPages.length)}.`,
      ),
    );
  }
  return chart;
}

function createSectionRow(section: Section, total: number): HTMLElement {
  const row = createElement("li", "section-row");
  const label = createTextElement("span", "section-label", section.heading);
  const track = createElement("span", "section-track");
  const bar = createElement("span", "section-bar");
  const share = total === 0 ? 0 : (section.characters / total) * 100;
  bar.style.width = `${share}%`;
  bar.setAttribute("aria-hidden", "true");
  track.setAttribute(
    "aria-label",
    `${section.heading}: ${formatNumber(section.characters)} characters`,
  );
  track.append(bar);
  const name = createElement("span", "section-name");
  name.append(label, createTextElement("span", "section-page", `p. ${section.page}`));
  row.append(
    name,
    track,
    createTextElement("span", "section-count", formatNumber(section.characters)),
  );
  return row;
}

function createAuthorLines(report: PaperReport): HTMLElement {
  const authors = createElement("section");
  authors.setAttribute("aria-label", "Authors and locations");
  const corresponding = report.correspondingAuthors.map(getAuthorName);
  const correspondingText = formatCorrespondingAuthors(corresponding);
  authors.append(
    createTextElement(
      "p",
      "info-line",
      `Corresponding author${pluralSuffix(corresponding.length)}: ${correspondingText}`,
    ),
    createTextElement("p", "info-line", formatAffiliationLocation(report)),
  );
  if (report.studySites.length > 0) {
    authors.append(
      createTextElement("p", "info-line", `Reported study sites: ${report.studySites.join(", ")}`),
    );
  }
  return authors;
}

function readingStep(report: PaperReport): [string, string] {
  if (report.articleType === "Review") {
    return [
      "Trace a claim",
      "Choose one claim and follow its citation. What did the original study measure?",
    ];
  }
  if (
    report.articleType === "Book" ||
    report.articleType === "Thesis / dissertation" ||
    (report.articleType === "Other" &&
      /^(?:supplement|this chapter)/i.test(report.articleTypeEvidence?.label ?? ""))
  ) {
    return [
      "Check the source",
      "W2 calls for a complete research paper. Can you locate the journal article that reports these data?",
    ];
  }
  const methods = report.sections.find((section) => isMethodsHeading(section.heading));
  const results = report.sections.find((section) => isResultsHeading(section.heading));
  const clue = report.readingClue;
  const target = clue ?? report.figures[0] ?? report.tables[0];
  if (target === undefined) {
    if (results !== undefined) {
      return [
        `Results / PDF p. ${results.page}`,
        "Pick one result. What did the authors measure, and how did they measure it?",
      ];
    }
    return [
      "Find the evidence",
      "Can you find one figure or table you want to understand and see how the authors got those data?",
    ];
  }
  const questions = {
    Variation:
      "How do the authors show variation or uncertainty? Look for a definition in the caption.",
    "Sample size": "What does one observation represent? Check how many were measured.",
    Comparison: "Which groups or conditions are compared? What changes between them?",
  };
  const question =
    clue === undefined
      ? "What does the caption tell you about how the authors got these data?"
      : questions[clue.kind];
  const next = methods === undefined ? "" : ` Check the methods on PDF p. ${methods.page}.`;
  return [`${target.label} / PDF p. ${target.page}`, question + next];
}

function createPrompt(report: PaperReport): HTMLElement {
  const prompt = createElement("aside", "w2-prompt");
  const [target, question] = readingStep(report);
  prompt.append(createTextElement("strong", "", target), createTextElement("span", "", question));
  return prompt;
}

function createDetails(report: PaperReport, metric?: JournalMetric): HTMLElement {
  const details = document.createElement("details");
  const summary = document.createElement("summary");
  summary.textContent = "Show details";
  const content = createElement("div", "details-content");
  content.append(
    createSectionDetails(report),
    createCaptionDetails("Figures", report.figures, "No main-article figures detected."),
    createCaptionDetails("Tables", report.tables, "No main-article tables detected."),
    createAuthorDetails(report),
    createEvidenceDetails(report),
    createCitationDetails(report, metric),
  );
  details.append(summary, content);
  return details;
}

function createSectionDetails(report: PaperReport): HTMLElement {
  const section = createDetailSection("Sections");
  const list = createElement("ul", "detail-list");
  const chartTotal = sumCharacters(report.sections);
  list.append(
    createTextElement(
      "li",
      "detail-muted",
      `Chart bars compare ${formatNumber(chartTotal)} detected characters in top-level sections; References are separate.`,
    ),
  );
  for (const item of report.sections) {
    const entry = createTextElement(
      "li",
      "",
      `${item.heading}, pages ${formatPageRange(item.page, item.endPage)}`,
    );
    if (item.subsections.length > 0) {
      const subsections = createElement("ul", "detail-list");
      for (const subsection of item.subsections) {
        subsections.append(
          createTextElement("li", "detail-muted", `${subsection.label}, page ${subsection.page}`),
        );
      }
      entry.append(subsections);
    }
    list.append(entry);
  }
  if (report.references !== undefined) {
    const inferred = report.references.heading === "References (inferred)";
    list.append(
      createTextElement(
        "li",
        "",
        `References${inferred ? " (inferred boundary)" : ""}, pages ${formatPageRange(report.references.page, report.references.endPage)}`,
      ),
    );
  }
  for (const item of report.auxiliarySections ?? []) {
    list.append(
      createTextElement(
        "li",
        "detail-muted",
        `Outside the chart: ${item.heading}, pages ${formatPageRange(item.page, item.endPage)}, ${formatNumber(item.characters)} characters`,
      ),
    );
  }
  section.append(list);
  return section;
}

function createCaptionDetails(
  heading: string,
  references: PageReference[],
  empty: string,
): HTMLElement {
  const section = createDetailSection(heading);
  if (references.length === 0) {
    section.append(createTextElement("p", "detail-muted", empty));
    return section;
  }
  const list = createElement("ul", "detail-list");
  for (const reference of references) {
    list.append(createTextElement("li", "", `${reference.label}, page ${reference.page}`));
  }
  section.append(list);
  return section;
}

function createAuthorDetails(report: PaperReport): HTMLElement {
  const section = createDetailSection("Corresponding-author notes and locations");
  const list = createElement("ul", "detail-list");
  if (report.affiliationCountries.length > 0) {
    list.append(
      createTextElement(
        "li",
        "",
        `Affiliation countries: ${report.affiliationCountries.join(", ")}`,
      ),
    );
  }
  for (const author of report.correspondingAuthors) {
    const affiliation = author.affiliation === undefined ? "" : `, ${author.affiliation}`;
    list.append(
      createTextElement("li", "", `${author.name}${affiliation}, author note page ${author.page}`),
    );
  }
  for (const site of report.studySiteEvidence) {
    list.append(
      createTextElement("li", "", `Study site evidence: ${site.label}, page ${site.page}`),
    );
  }
  if (list.childElementCount === 0) {
    list.append(
      createTextElement("li", "detail-muted", "No author note or study-site evidence detected."),
    );
  }
  section.append(list);
  return section;
}

function createEvidenceDetails(report: PaperReport): HTMLElement {
  const section = createDetailSection("Evidence of original data");
  const evidence = report.originalDataEvidence;
  const articleTypeEvidence = report.articleTypeEvidence;
  const list = createElement("ul", "detail-list");
  if (evidence !== undefined) {
    list.append(createTextElement("li", "", `${evidence.label}, page ${evidence.page}`));
  } else {
    list.append(
      createTextElement(
        "li",
        "detail-muted",
        "No original-data evidence detected. Check a result and how the authors got those data.",
      ),
    );
  }
  if (articleTypeEvidence !== undefined) {
    list.append(
      createTextElement(
        "li",
        "",
        `Article type evidence: ${articleTypeEvidence.label}, page ${articleTypeEvidence.page}`,
      ),
    );
  }
  section.append(list);
  return section;
}

function createCitationDetails(report: PaperReport, metric?: JournalMetric): HTMLElement {
  const section = createDetailSection("Citation and journal");
  const list = createElement("ul", "detail-list");
  if (report.preprintEvidence !== undefined) {
    list.append(
      createTextElement(
        "li",
        "",
        `Preprint notice on PDF page ${report.preprintEvidence.page}: ${report.preprintEvidence.label}`,
      ),
    );
  }
  const identifier = report.doi ?? report.pmid;
  const identifierName = report.doi === undefined ? "PMID" : "DOI";
  if (identifier !== undefined) {
    const href =
      report.doi === undefined
        ? `https://pubmed.ncbi.nlm.nih.gov/${identifier}/`
        : `https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(identifier)}%5Bdoi%5D`;
    const link = document.createElement("a");
    link.className = "citation-link";
    link.href = href;
    link.target = "_blank";
    link.rel = "noreferrer";
    link.textContent = `Check citation in PubMed (${identifierName}: ${identifier})`;
    list.append(createElementWithChild("li", link));
  } else {
    list.append(
      createTextElement("li", "detail-muted", "No DOI or PMID detected for a PubMed lookup."),
    );
  }
  list.append(createMetricSourceSlot(metric));
  section.append(list);
  return section;
}

function createMetricSourceSlot(metric?: JournalMetric): HTMLElement {
  const sourceSlot = createElement("li");
  sourceSlot.dataset.testid = "journal-metric-source";
  sourceSlot.hidden = metric === undefined;
  if (metric !== undefined) {
    sourceSlot.append(createMetricSource(metric));
  }
  return sourceSlot;
}

function createMetricSource(metric: JournalMetric): HTMLElement {
  const source = document.createElement("a");
  source.className = "citation-link";
  source.href = metric.url;
  source.target = "_blank";
  source.rel = "noreferrer";
  source.textContent = `OpenAlex journal metric source (snapshot: ${metric.snapshotDate})`;
  return source;
}

function createDetailSection(heading: string): HTMLElement {
  const section = document.createElement("section");
  section.append(createTextElement("h3", "", heading));
  return section;
}

function createElement(tagName: string, className?: string): HTMLElement {
  const element = document.createElement(tagName);
  if (className !== undefined && className.length > 0) {
    element.className = className;
  }
  return element;
}

function createTextElement(tagName: string, className: string, text: string): HTMLElement {
  const element = createElement(tagName, className);
  element.textContent = text;
  return element;
}

function createElementWithChild(tagName: string, child: HTMLElement): HTMLElement {
  const element = document.createElement(tagName);
  element.append(child);
  return element;
}

function sumCharacters(sections: Section[]): number {
  let total = 0;
  for (const section of sections) {
    total += section.characters;
  }
  return total;
}

function getAuthorName(author: { name: string }): string {
  return author.name;
}

function formatCorrespondingAuthors(authors: string[]): string {
  if (authors.length === 0) {
    return "Not detected";
  }
  if (authors.length === 1) {
    return authors[0] ?? "Not detected";
  }
  return `${authors[0] ?? "Not detected"} and ${authors.length - 1} more`;
}

function formatAffiliationLocation(report: PaperReport): string {
  const location = report.affiliationLocation;
  if (location === undefined) {
    return "Affiliation location: Not detected";
  }

  switch (location.source) {
    case "corresponding-author":
      return `Corresponding author location: ${location.label}`;
    case "affiliation-country":
      return `Most common affiliation country: ${location.label}`;
    case "affiliation-region":
      return `Most common affiliation region: ${location.label}`;
  }
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}

function formatDecimal(value: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);
}

function formatPageRange(start: number, end: number): string {
  return start === end ? start.toString() : `${start}-${end}`;
}

function pluralSuffix(count: number): string {
  return count === 1 ? "" : "s";
}

function formatCaptionCount(count: number, isPartial: boolean): string {
  const detected = count === 0 ? "None detected" : `${count} detected`;
  return isPartial ? `${detected} (partial)` : detected;
}
