/* Score the complete corpus against independently reviewed PDF labels. */
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { additionalArticleTypes } from "../src/paper_report.ts";
import { hasMethodsHeading, hasSupplement } from "./corpus_scoring_fields.mjs";

const execFileAsync = promisify(execFile);
const REQUIRED_SHARDS = 25;
const REQUIRED_ROWS = 847;
const REQUIRED_LABELS = [
  "title",
  "journal",
  "year",
  "articleType",
  "figures",
  "tables",
  "methods",
  "references",
  "supplement",
  "correspondingAuthor",
  "mainSections",
  "evidence",
  "review",
];
const HERE = dirname(fileURLToPath(import.meta.url));

function fail(message) {
  throw new Error(`full paper corpus evaluation: ${message}`);
}

function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function csv(value) {
  const text = value === null || value === undefined ? "" : String(value);
  const safe = /^[\t\r\n ]*[=+@-]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

function normalizedText(value) {
  return typeof value === "string"
    ? value
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/^\s*(?:\d+(?:\.\d+)*[.)]?|[ivxlcdm]+[.)]?)\s+/i, "")
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim()
        .toLowerCase()
    : null;
}

// Keep the original corpus categories while retaining specific labels in per-paper output.
const secondaryTypes = new Set(additionalArticleTypes.map(normalizedText));

function normalizedArticleType(value) {
  let type = normalizedText(value);
  if (type === null) return null;
  if (type.startsWith("other ")) type = type.slice("other ".length);
  if (
    type === "research article" ||
    type === "original research" ||
    type === "original research article" ||
    type === "original article"
  )
    return "research article";
  if (type === "mini review" || type === "review article" || type === "review") return "review";
  if (
    type === "research letter" ||
    type === "letter" ||
    type === "letter correspondence" ||
    type === "correspondence"
  )
    return "letter correspondence";
  if (type === "thesis dissertation" || type === "thesis" || type === "dissertation")
    return "thesis dissertation";
  if (type === "book") return "book";
  if (secondaryTypes.has(type)) return "other";
  if (type.startsWith("other ") || value.trim().toLowerCase().startsWith("other:")) return "other";
  return type;
}

function canonicalArticleType(value) {
  const type = normalizedArticleType(value);
  return (
    {
      "research article": "Research article",
      review: "Review",
      "letter correspondence": "Letter / correspondence",
      "thesis dissertation": "Thesis / dissertation",
      book: "Book",
      other: "Other",
    }[type] ?? value
  );
}

function exactResult(expected, detected, normalizer = (value) => value) {
  if (expected === null) return "unassessed";
  if (detected === null) return "missing";
  return normalizer(expected) === normalizer(detected) ? "matched" : "different";
}

function integerResult(expected, detected) {
  if (expected === null) return "unassessed";
  if (detected === null) return "missing";
  return expected === detected ? "matched" : "different";
}

function binaryOutcome(expected, detected) {
  if (expected === null) return "unassessed";
  if (expected) return detected ? "TP" : "FN";
  return detected ? "FP" : "TN";
}

function validateLabel(value, index) {
  if (!isObject(value) || value.index !== index)
    fail(`label row ${index} must have the expected manifest index`);
  for (const key of REQUIRED_LABELS) {
    if (!Object.hasOwn(value, key)) fail(`label row ${index} is missing ${key}`);
  }
  for (const key of ["title", "journal", "articleType"]) {
    if (!(value[key] === null || (typeof value[key] === "string" && value[key].trim() !== "")))
      fail(`label row ${index} has an invalid ${key}`);
  }
  if (!(value.year === null || (Number.isInteger(value.year) && value.year > 0)))
    fail(`label row ${index} has an invalid year`);
  for (const key of ["figures", "tables"]) {
    if (!(value[key] === null || (Number.isInteger(value[key]) && value[key] >= 0)))
      fail(`label row ${index} has an invalid ${key} count`);
  }
  for (const key of ["methods", "references", "supplement", "correspondingAuthor"]) {
    if (!(value[key] === null || typeof value[key] === "boolean"))
      fail(`label row ${index} has an invalid ${key} decision`);
  }
  if (!(
    value.mainSections === null ||
    (Array.isArray(value.mainSections) &&
      value.mainSections.every(
        (section) =>
          isObject(section) &&
          typeof section.heading === "string" &&
          section.heading.trim() !== "" &&
          (section.page === null || (Number.isInteger(section.page) && section.page > 0)),
      ))
  ))
    fail(`label row ${index} has invalid mainSections`);
  if (typeof value.evidence !== "string" || value.evidence.trim() === "")
    fail(`label row ${index} needs source evidence or an explanation for unknowns`);
  if (typeof value.review !== "string" || value.review.trim() === "")
    fail(`label row ${index} needs a review-status note`);
  return value;
}

async function readShards(directory) {
  const labels = [];
  const shardPaths = [];
  const labelHash = createHash("sha256");
  for (let number = 1; number <= REQUIRED_SHARDS; number += 1) {
    const shard = `A${String(number).padStart(2, "0")}.json`;
    const path = join(directory, shard);
    let parsed;
    try {
      const contents = await readFile(path);
      labelHash.update(contents);
      labelHash.update("\0");
      parsed = JSON.parse(contents.toString("utf8"));
    } catch (error) {
      fail(`cannot read label shard ${shard}: ${error.message}`);
    }
    if (!isObject(parsed) || !Array.isArray(parsed.checks))
      fail(`label shard ${shard} must contain a checks array`);
    shardPaths.push(path);
    labels.push(...parsed.checks);
  }
  if (labels.length !== REQUIRED_ROWS)
    fail(`expected ${REQUIRED_ROWS} labels, found ${labels.length}`);
  const byIndex = new Map();
  for (let index = 1; index <= REQUIRED_ROWS; index += 1) {
    const label = validateLabel(labels[index - 1], index);
    if (byIndex.has(label.index)) fail(`duplicate label index ${label.index}`);
    byIndex.set(label.index, label);
  }
  return {
    labels: [...byIndex.values()],
    shardPaths,
    labelFilesSha256: labelHash.digest("hex"),
  };
}

function mainSections(value) {
  return Array.isArray(value) ? value : [];
}

function isReferenceHeading(heading) {
  return ["references", "bibliography", "literature cited"].includes(normalizedText(heading));
}

function hasExplicitArticleType(value) {
  return (
    typeof value === "string" &&
    !["undetermined", "likely research article"].includes(normalizedText(value))
  );
}

function articleTypeStatus(expected, detected) {
  if (!hasExplicitArticleType(expected)) return "unassessed";
  if (!hasExplicitArticleType(detected)) return "missing";
  return exactResult(expected, detected, normalizedArticleType);
}

function articleTypeMetric(labels, results) {
  const statuses = labels
    .map((label) => articleTypeStatus(label.articleType, results[label.index - 1].articleType))
    .filter((status) => status !== "unassessed");
  const matched = statuses.filter((status) => status === "matched").length;
  const missing = statuses.filter((status) => status === "missing").length;
  const different = statuses.filter((status) => status === "different").length;
  const assessed = matched + missing + different;
  return {
    assessed,
    unknown: labels.length - assessed,
    matched,
    missing,
    different,
    reported: matched + different,
    positiveSupport: assessed,
    negativeSupport: null,
    confusion: {
      truePositive: matched,
      falsePositive: different,
      falseNegative: missing + different,
      trueNegative: null,
    },
    precision: matched + different === 0 ? null : matched / (matched + different),
    recall: assessed === 0 ? null : matched / assessed,
    sensitivity: assessed === 0 ? null : matched / assessed,
    specificity: null,
    accuracy: assessed === 0 ? null : matched / assessed,
    reportableRate: assessed === 0 ? null : (matched + different) / assessed,
  };
}

function headingStatuses(label, result) {
  const expected = mainSections(label.mainSections).filter(
    (section) => !isReferenceHeading(section.heading),
  );
  const detected = Array.isArray(result.sections) ? result.sections : [];
  const used = new Set();
  const rows = expected.map((section) => {
    const position = detected.findIndex(
      (candidate, candidateIndex) =>
        !used.has(candidateIndex) &&
        normalizedText(candidate.heading) === normalizedText(section.heading),
    );
    if (position < 0) {
      return { expected: section.heading, detected: null, status: "missing" };
    }
    used.add(position);
    return {
      expected: section.heading,
      detected: detected[position].heading,
      status: "matched",
    };
  });
  return rows;
}

function buildPerPaperRows(labels, results, pageChecks) {
  const header = [
    "index",
    "filename",
    "status",
    "title_expected",
    "title_detected",
    "title_status",
    "journal_expected",
    "journal_detected",
    "journal_status",
    "year_expected",
    "year_detected",
    "year_status",
    "article_type_expected",
    "article_type_detected",
    "article_type_status",
    "page_count_expected",
    "page_count_detected",
    "page_count_status",
    "figures_expected",
    "figures_detected",
    "figures_status",
    "figures_presence_expected",
    "figures_presence_detected",
    "figures_presence_outcome",
    "tables_expected",
    "tables_detected",
    "tables_status",
    "tables_presence_expected",
    "tables_presence_detected",
    "tables_presence_outcome",
    "methods_expected",
    "methods_detected",
    "methods_outcome",
    "references_expected",
    "references_detected",
    "references_outcome",
    "supplement_expected",
    "supplement_detected",
    "supplement_outcome",
    "corresponding_author_expected",
    "corresponding_author_detected",
    "corresponding_author_outcome",
    "headings_expected",
    "headings_detected",
    "headings_matched",
    "headings_missing",
    "source_evidence",
    "review_note",
  ];
  const rows = [];
  for (const label of labels) {
    const result = results[label.index - 1];
    const pages = pageChecks[label.index - 1].pages;
    const sections = mainSections(label.mainSections);
    const heading = headingStatuses(label, result);
    const rawMethods = hasMethodsHeading(result);
    const rawReferences =
      result.referencesCharacters !== null && result.referencesCharacters !== undefined;
    const rawSupplement = hasSupplement(result);
    const rawCorresponding =
      Array.isArray(result.correspondingAuthors) && result.correspondingAuthors.length > 0;
    const rawFigurePresence = result.figures > 0;
    const rawTablePresence = result.tables > 0;
    const values = [
      label.index,
      basename(label.file),
      result.status,
      label.title,
      result.title,
      exactResult(label.title, result.title, normalizedText),
      label.journal,
      result.journal,
      exactResult(label.journal, result.journal, normalizedText),
      label.year,
      result.year,
      integerResult(label.year, result.year),
      label.articleType,
      result.articleType,
      articleTypeStatus(label.articleType, result.articleType),
      pages,
      result.pages,
      integerResult(pages, result.pages),
      label.figures,
      result.figures,
      integerResult(label.figures, result.figures),
      label.figures === null ? null : label.figures > 0,
      rawFigurePresence,
      binaryOutcome(label.figures === null ? null : label.figures > 0, rawFigurePresence),
      label.tables,
      result.tables,
      integerResult(label.tables, result.tables),
      label.tables === null ? null : label.tables > 0,
      rawTablePresence,
      binaryOutcome(label.tables === null ? null : label.tables > 0, rawTablePresence),
      label.methods,
      rawMethods,
      binaryOutcome(label.methods, rawMethods),
      label.references,
      rawReferences,
      binaryOutcome(label.references, rawReferences),
      label.supplement,
      rawSupplement,
      binaryOutcome(label.supplement, rawSupplement),
      label.correspondingAuthor,
      rawCorresponding,
      binaryOutcome(label.correspondingAuthor, rawCorresponding),
      sections.map((item) => item.heading).join(" | "),
      result.sections.map((item) => item.heading).join(" | "),
      heading.filter((item) => item.status === "matched").length,
      heading.filter((item) => item.status === "missing").length,
      label.evidence,
      label.review,
    ];
    rows.push(Object.fromEntries(header.map((field, index) => [field, values[index]])));
  }
  return rows;
}

function buildPerPaperCsv(rows) {
  const header = Object.keys(rows[0]);
  return `${[header, ...rows.map((row) => header.map((field) => row[field]))]
    .map((row) => row.map(csv).join(","))
    .join("\n")}\n`;
}

async function main() {
  const [manifestPath, rawPath, pagePath, labelsDirectory, outputDirectory] = process.argv.slice(2);
  if (!manifestPath || !rawPath || !pagePath || !labelsDirectory || !outputDirectory)
    fail(
      "usage: node devel/evaluate_full_paper_corpus.mjs <manifest.txt> <raw.json> <page-reference.json> <labels-directory> <output-directory>",
    );
  const [manifestBytes, rawText, pageText] = await Promise.all([
    readFile(manifestPath),
    readFile(rawPath, "utf8"),
    readFile(pagePath, "utf8"),
  ]);
  const manifest = manifestBytes
    .toString("utf8")
    .split(/\r?\n/)
    .filter((line) => line.trim());
  const manifestSha256 = sha256(manifestBytes);
  const raw = JSON.parse(rawText);
  const pages = JSON.parse(pageText);
  if (!Array.isArray(raw.results) || raw.results.length !== REQUIRED_ROWS)
    fail(`raw predictions must contain exactly ${REQUIRED_ROWS} results`);
  if (raw.manifestSha256 !== manifestSha256 || pages.manifestSha256 !== manifestSha256)
    fail("manifest hash does not match raw predictions and independent page reference");
  if (manifest.length !== REQUIRED_ROWS) fail(`manifest must contain ${REQUIRED_ROWS} entries`);
  for (let index = 0; index < REQUIRED_ROWS; index += 1) {
    if (raw.results[index]?.index !== index + 1 || raw.results[index]?.file !== manifest[index])
      fail(`raw prediction ${index + 1} does not match manifest order and path`);
    if (pages.checks[index]?.index !== index + 1 || !Number.isInteger(pages.checks[index]?.pages))
      fail(`page reference ${index + 1} is missing or invalid`);
  }
  const { labels, shardPaths, labelFilesSha256 } = await readShards(labelsDirectory);
  const requireSourceBasenames = labels.some((label) => Object.hasOwn(label, "sourceBasename"));
  for (const [index, label] of labels.entries()) {
    if (index + 1 !== label.index) fail(`label order breaks at index ${index + 1}`);
    const file = manifest[index];
    if (requireSourceBasenames) {
      if (!Object.hasOwn(label, "sourceBasename"))
        fail(`label row ${label.index} is missing sourceBasename`);
      const expectedBasename = basename(file);
      if (label.sourceBasename !== expectedBasename)
        fail(
          `label row ${label.index} sourceBasename ${JSON.stringify(label.sourceBasename)} does not match manifest basename ${JSON.stringify(expectedBasename)}`,
        );
    }
    if (Object.hasOwn(label, "file") && label.file !== file)
      fail(`label row ${label.index} file does not match manifest path`);
    label.file = file;
  }
  await mkdir(outputDirectory, { recursive: true });
  const sourceChecksPath = join(outputDirectory, "source_checks_full.json");
  const comparisonPath = join(outputDirectory, "source_comparison_full.json");
  const evaluationPath = join(outputDirectory, "evaluation_full.json");
  const paperScoresPath = join(outputDirectory, "paper_scores.csv");
  const sourceChecks = {
    schemaVersion: 1,
    purpose: "Independent source labels for full-corpus metric evaluation.",
    selection: {
      manifest: manifestPath,
      manifestEntryCount: manifest.length,
      predictionConsulted: false,
    },
    checks: labels.map((label) => ({
      index: label.index,
      file: label.file,
      pdfPages: pages.checks[label.index - 1].pages,
      title: label.title,
      journal: label.journal,
      year: label.year,
      articleType: label.articleType === null ? null : canonicalArticleType(label.articleType),
      mainSections: label.mainSections ?? [],
      evidence: label.evidence,
      ambiguity: label.review,
    })),
  };
  await writeFile(sourceChecksPath, `${JSON.stringify(sourceChecks, null, 2)}\n`, "utf8");
  const node = process.execPath;
  const comparisonScript = join(HERE, "compare_paper_source_checks.mjs");
  const evaluatorScript = join(HERE, "evaluate_paper_corpus.mjs");
  await execFileAsync(node, [comparisonScript, rawPath, sourceChecksPath, comparisonPath], {
    maxBuffer: 8_000_000,
  });
  await execFileAsync(
    node,
    [evaluatorScript, rawPath, comparisonPath, pagePath, evaluationPath, ...shardPaths],
    { maxBuffer: 8_000_000 },
  );
  const comparison = JSON.parse(await readFile(comparisonPath, "utf8"));
  const metrics = JSON.parse(await readFile(evaluationPath, "utf8"));
  metrics.metrics.articleTypeAllCategories = articleTypeMetric(labels, raw.results);
  const paperRows = buildPerPaperRows(labels, raw.results, pages.checks);
  const perPaperCsv = buildPerPaperCsv(paperRows);
  await writeFile(paperScoresPath, perPaperCsv, "utf8");
  const paperScoresJsonPath = join(outputDirectory, "paper_scores.json");
  await writeFile(paperScoresJsonPath, `${JSON.stringify(paperRows, null, 2)}\n`, "utf8");
  const summary = {
    schemaVersion: 1,
    methodology: {
      articleType:
        "Exact category agreement after normalizing explicit equivalents: Mini Review to Review, Research Letter to Letter / correspondence, and lower-priority formats and remaining Other: labels to Other. The original source label and evidence remain in the per-paper records.",
      headings:
        "Independently verified main-section heading examples are recall-only. Unlisted headings are not treated as negatives.",
      unknowns:
        "Null source labels are unassessed and excluded from that field's denominator. Exact value errors are reported separately from binary presence detections.",
    },
    provenance: {
      manifestSha256,
      predictionFileSha256: sha256(Buffer.from(rawText)),
      rawBundleSha256: raw.bundleSha256,
      rawGeneratedAt: raw.generatedAt,
      rawResultCount: raw.results.length,
      sourceLabelFilesSha256: labelFilesSha256,
      sourceLabelCount: labels.length,
      sourceComparisonCount: comparison.comparisons.length,
      pageReferenceTool: pages.tool?.name ?? pages.tool ?? null,
    },
    metrics,
    perPaper: {
      csv: basename(paperScoresPath),
      json: basename(paperScoresJsonPath),
    },
  };
  const summaryPath = join(outputDirectory, "summary.json");
  await writeFile(summaryPath, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
  process.stdout.write(
    `Scored ${labels.length} labeled PDFs against ${raw.results.length} predictions.\n`,
  );
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
