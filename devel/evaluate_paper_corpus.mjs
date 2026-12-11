/* Evaluate extracted paper facts against independent PDF references. */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { hasMethodsHeading, hasSupplement } from "./corpus_scoring_fields.mjs";

function fail(message) {
  throw new Error(`paper corpus evaluation: ${message}`);
}

function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nonnegativeInteger(value) {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;
}

function positiveInteger(value) {
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : null;
}

function metric(numerator, denominator) {
  return denominator === 0 ? null : numerator / denominator;
}

function labeledEntries(entries, label) {
  if (!Array.isArray(entries)) fail(`${label} must contain a checks array`);
  const seen = new Set();
  const result = new Map();
  for (const entry of entries) {
    if (!isObject(entry) || !positiveInteger(entry.index)) fail(`${label} has an invalid index`);
    if (seen.has(entry.index)) fail(`${label} repeats index ${entry.index}`);
    seen.add(entry.index);
    result.set(entry.index, entry);
  }
  return result;
}

function binaryMetric(rows) {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;
  for (const row of rows) {
    if (row.expected === true && row.detected === true) tp += 1;
    if (row.expected === false && row.detected === true) fp += 1;
    if (row.expected === true && row.detected === false) fn += 1;
    if (row.expected === false && row.detected === false) tn += 1;
  }
  return {
    evaluated: rows.length,
    positiveSupport: tp + fn,
    negativeSupport: tn + fp,
    confusion: { truePositive: tp, falsePositive: fp, falseNegative: fn, trueNegative: tn },
    precision: metric(tp, tp + fp),
    recall: metric(tp, tp + fn),
    sensitivity: metric(tp, tp + fn),
    specificity: metric(tn, tn + fp),
  };
}

function exactMetric(rows) {
  let matched = 0;
  let missing = 0;
  let different = 0;
  for (const row of rows) {
    if (row.status === "matched") matched += 1;
    if (row.status === "missing") missing += 1;
    if (row.status === "different") different += 1;
  }
  return {
    evaluated: matched + missing + different,
    reported: matched + different,
    reportableRate: metric(matched + different, matched + missing + different),
    positiveSupport: matched + missing + different,
    negativeSupport: null,
    confusion: {
      truePositive: matched,
      falsePositive: different,
      falseNegative: missing + different,
      trueNegative: null,
    },
    precision: metric(matched, matched + different),
    recall: metric(matched, matched + different + missing),
    sensitivity: metric(matched, matched + different + missing),
    specificity: null,
  };
}

function exactNumbers(labels, rawByIndex, property) {
  const rows = [];
  for (const [index, label] of labels) {
    const expected = nonnegativeInteger(label[property]);
    if (expected === null) continue;
    const detected = nonnegativeInteger(rawByIndex.get(index)?.[property]);
    rows.push({
      status: detected === null ? "missing" : detected === expected ? "matched" : "different",
      difference: detected === null ? null : Math.abs(detected - expected),
    });
  }
  const result = exactMetric(rows);
  const differences = rows.filter((row) => row.difference !== null).map((row) => row.difference);
  return {
    ...result,
    meanAbsoluteError:
      differences.length === 0
        ? null
        : differences.reduce((sum, value) => sum + value, 0) / differences.length,
  };
}

function binaryFromLabels(labels, rawByIndex, property, predicate) {
  const rows = [];
  let unavailablePredictions = 0;
  for (const [index, label] of labels) {
    const rawValue = label[property];
    const value =
      property === "figures" || property === "tables"
        ? nonnegativeInteger(rawValue) === null
          ? null
          : rawValue > 0
        : rawValue;
    if (value !== true && value !== false) continue;
    const result = rawByIndex.get(index);
    if (
      (property === "figures" || property === "tables") &&
      nonnegativeInteger(result?.[property]) === null
    )
      unavailablePredictions += 1;
    rows.push({ expected: value, detected: predicate(result) });
  }
  return { ...binaryMetric(rows), unavailablePredictions };
}

function comparisonExact(comparison, field) {
  const totals = comparison?.totals?.[field];
  if (!isObject(totals)) fail(`comparison has no totals for ${field}`);
  const rows = [];
  for (const status of ["matched", "missing", "different"]) {
    const count = nonnegativeInteger(totals[status]);
    if (count === null) fail(`comparison ${field}.${status} is invalid`);
    rows.push(...Array.from({ length: count }, () => ({ status })));
  }
  return exactMetric(rows);
}

function comparisonHeadingRecall(comparison) {
  const totals = comparison?.totals?.headings;
  if (!isObject(totals)) fail("comparison has no heading totals");
  const matched = nonnegativeInteger(totals.matched);
  const missing = nonnegativeInteger(totals.missing);
  if (matched === null || missing === null) fail("comparison heading totals are invalid");
  return {
    evaluated: matched + missing,
    positiveSupport: matched + missing,
    negativeSupport: null,
    confusion: {
      truePositive: matched,
      falsePositive: null,
      falseNegative: missing,
      trueNegative: null,
    },
    precision: null,
    recall: metric(matched, matched + missing),
    sensitivity: metric(matched, matched + missing),
    specificity: null,
  };
}

function validateInputs(raw, comparison, pages, labelMaps) {
  if (!Array.isArray(raw.results)) fail("raw results must contain a results array");
  const rawByIndex = labeledEntries(raw.results, "raw results");
  if (rawByIndex.size !== raw.results.length) fail("raw result indexes are invalid");
  if (comparison?.inputs?.rawManifestSha256 !== raw.manifestSha256)
    fail("comparison manifest hash does not match raw results");
  if (comparison?.inputs?.rawBundleSha256 !== raw.bundleSha256)
    fail("comparison bundle hash does not match raw results");
  if (comparison?.inputs?.rawGeneratedAt !== raw.generatedAt)
    fail("comparison generation time does not match raw results");
  if (
    comparison?.inputs?.rawResultCount !== undefined &&
    comparison.inputs.rawResultCount !== raw.results.length
  )
    fail("comparison result count does not match raw results");
  if (!Array.isArray(comparison.comparisons)) fail("comparison must contain a comparisons array");
  const comparisonIndexes = new Set();
  for (const entry of comparison.comparisons) {
    if (!isObject(entry) || !positiveInteger(entry.index)) fail("comparison has an invalid index");
    if (comparisonIndexes.has(entry.index)) fail(`comparison repeats index ${entry.index}`);
    comparisonIndexes.add(entry.index);
    if (!rawByIndex.has(entry.index))
      fail(`comparison index ${entry.index} is absent from raw results`);
  }
  if (
    comparison?.inputs?.oracleCheckCount !== undefined &&
    comparison.inputs.oracleCheckCount !== comparisonIndexes.size
  )
    fail("comparison oracle check count does not match its comparisons");
  if (!isObject(pages) || pages.manifestSha256 !== raw.manifestSha256)
    fail("page reference manifest hash does not match raw results");
  const pageByIndex = labeledEntries(pages.checks, "page reference");
  for (const [index, entry] of pageByIndex) {
    if (!(entry.pages === null || positiveInteger(entry.pages)))
      fail(`page reference has an invalid page count for index ${index}`);
  }
  if (pageByIndex.size !== rawByIndex.size) fail("page reference does not cover every raw result");
  for (const index of rawByIndex.keys()) {
    if (!pageByIndex.has(index)) fail(`page reference misses raw index ${index}`);
  }
  for (const labels of labelMaps) {
    for (const index of labels.keys()) {
      if (!rawByIndex.has(index))
        fail(`structural label index ${index} is absent from raw results`);
      if (!comparisonIndexes.has(index))
        fail(`structural label index ${index} is absent from the frozen comparison`);
    }
  }
  return { rawByIndex, pageByIndex };
}

function structuralMetrics(labels, rawByIndex) {
  return {
    figureCount: exactNumbers(labels, rawByIndex, "figures"),
    tableCount: exactNumbers(labels, rawByIndex, "tables"),
    mainFigures: binaryFromLabels(labels, rawByIndex, "figures", (result) => result?.figures > 0),
    mainTables: binaryFromLabels(labels, rawByIndex, "tables", (result) => result?.tables > 0),
    methodsHeading: binaryFromLabels(labels, rawByIndex, "methods", hasMethodsHeading),
    references: binaryFromLabels(
      labels,
      rawByIndex,
      "references",
      (result) =>
        result?.referencesCharacters !== null && result?.referencesCharacters !== undefined,
    ),
    supplement: binaryFromLabels(labels, rawByIndex, "supplement", hasSupplement),
    correspondingAuthor: binaryFromLabels(
      labels,
      rawByIndex,
      "correspondingAuthor",
      (result) =>
        Array.isArray(result?.correspondingAuthors) && result.correspondingAuthors.length > 0,
    ),
  };
}

function methodology() {
  return {
    exact:
      "A wrong labeled value counts as one false positive and one false negative. Specificity is unavailable because these are positive-fact labels rather than exhaustive negative classes.",
    binary:
      "Binary scores treat a missing or unavailable app value as a negative decision. Null source labels are excluded from that metric; figure/table unavailable predictions are counted separately.",
    headings:
      "The frozen heading audit lists expected headings without an exhaustive set of non-headings, so it supports recall and sensitivity only.",
  };
}

async function evaluateStructuralOnly(rawPath, evaluationPath, labelPaths) {
  if (!rawPath || !evaluationPath || labelPaths.length === 0)
    fail(
      "usage: node devel/evaluate_paper_corpus.mjs --structural-only <raw_results.json> <evaluation.json> <structural_labels.json>...",
    );
  const [rawText, ...labelTexts] = await Promise.all([
    readFile(rawPath, "utf8"),
    ...labelPaths.map((path) => readFile(path, "utf8")),
  ]);
  const raw = JSON.parse(rawText);
  if (!Array.isArray(raw.results)) fail("raw results must contain a results array");
  const rawByIndex = labeledEntries(raw.results, "raw results");
  if (rawByIndex.size !== raw.results.length) fail("raw result indexes are invalid");
  const labels = new Map();
  for (const [position, text] of labelTexts.entries()) {
    const labelMap = labeledEntries(JSON.parse(text).checks, `labels ${position + 1}`);
    for (const [index, label] of labelMap) {
      if (labels.has(index)) fail(`structural labels repeat index ${index}`);
      if (!rawByIndex.has(index))
        fail(`structural label index ${index} is absent from raw results`);
      labels.set(index, label);
    }
  }
  const result = {
    schemaVersion: 1,
    scope:
      "Structural labels only. Citation, heading-recall, and page-count metrics are intentionally omitted.",
    inputs: {
      rawManifestSha256: raw.manifestSha256,
      rawBundleSha256: raw.bundleSha256,
      rawGeneratedAt: raw.generatedAt,
      rawResultCount: raw.results.length,
      structuralLabelFiles: labelPaths.length,
      structuralLabeledPapers: labels.size,
    },
    methodology: methodology(),
    metrics: structuralMetrics(labels, rawByIndex),
  };
  await mkdir(dirname(evaluationPath), { recursive: true });
  await writeFile(evaluationPath, `${JSON.stringify(result, null, 2)}\n`, "utf8");
  process.stdout.write(
    `Evaluated ${raw.results.length} PDFs with ${labels.size} structural labels.\n`,
  );
}

async function main() {
  const paths = process.argv.slice(2);
  if (paths[0] === "--structural-only") {
    await evaluateStructuralOnly(paths[1], paths[2], paths.slice(3));
    return;
  }
  const [rawPath, comparisonPath, pagePath, evaluationPath, ...labelPaths] = paths;
  if (!rawPath || !comparisonPath || !pagePath || !evaluationPath || labelPaths.length === 0)
    fail(
      "usage: node devel/evaluate_paper_corpus.mjs <raw_results.json> <comparison.json> <page_reference.json> <evaluation.json> <structural_labels.json>...",
    );
  const [rawText, comparisonText, pageText, ...labelTexts] = await Promise.all([
    readFile(rawPath, "utf8"),
    readFile(comparisonPath, "utf8"),
    readFile(pagePath, "utf8"),
    ...labelPaths.map((path) => readFile(path, "utf8")),
  ]);
  const raw = JSON.parse(rawText);
  const comparison = JSON.parse(comparisonText);
  const pages = JSON.parse(pageText);
  const labelMaps = labelTexts.map((text, index) =>
    labeledEntries(JSON.parse(text).checks, `labels ${index + 1}`),
  );
  const labels = new Map();
  for (const labelMap of labelMaps) {
    for (const [index, label] of labelMap) {
      if (labels.has(index)) fail(`structural labels repeat index ${index}`);
      labels.set(index, label);
    }
  }
  const { rawByIndex, pageByIndex } = validateInputs(raw, comparison, pages, [labels]);
  const pageRows = [];
  for (const [index, reference] of pageByIndex) {
    const expected = positiveInteger(reference.pages);
    if (expected === null) continue;
    const detected = positiveInteger(rawByIndex.get(index).pages);
    pageRows.push({
      status: detected === null ? "missing" : detected === expected ? "matched" : "different",
      difference: detected === null ? null : Math.abs(detected - expected),
    });
  }
  const pageMetric = exactMetric(pageRows);
  const pageDifferences = pageRows
    .filter((row) => row.difference !== null)
    .map((row) => row.difference);
  const result = {
    schemaVersion: 1,
    inputs: {
      rawManifestSha256: raw.manifestSha256,
      rawBundleSha256: raw.bundleSha256,
      rawGeneratedAt: raw.generatedAt,
      rawResultCount: raw.results.length,
      comparisonSchemaVersion: comparison.schemaVersion ?? null,
      pageReferenceTool:
        typeof pages.tool === "string"
          ? pages.tool
          : typeof pages.tool?.name === "string"
            ? pages.tool.name
            : null,
      structuralLabelFiles: labelPaths.length,
      structuralLabeledPapers: labels.size,
    },
    methodology: methodology(),
    metrics: {
      pageCount: {
        ...pageMetric,
        unavailablePredictions: pageRows.filter((row) => row.status === "missing").length,
        meanAbsoluteError:
          pageDifferences.length === 0
            ? null
            : pageDifferences.reduce((sum, value) => sum + value, 0) / pageDifferences.length,
      },
      title: comparisonExact(comparison, "title"),
      journal: comparisonExact(comparison, "journal"),
      publicationYear: comparisonExact(comparison, "year"),
      articleType: comparisonExact(comparison, "articleType"),
      headingRecall: comparisonHeadingRecall(comparison),
      ...structuralMetrics(labels, rawByIndex),
    },
  };
  await mkdir(dirname(evaluationPath), { recursive: true });
  await writeFile(evaluationPath, `${JSON.stringify(result, null, 2)}\n`, "utf8");
  process.stdout.write(
    `Evaluated ${raw.results.length} PDFs with ${labels.size} structural labels.\n`,
  );
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
