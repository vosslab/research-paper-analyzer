/* Compare a frozen, hand-checked PDF sample with corpus-runner output. */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

const REFERENCE_HEADINGS = new Set(["references", "bibliography", "literature cited"]);

function fail(message) {
  throw new Error(`source-check comparison: ${message}`);
}

function asNull(value) {
  return value === undefined || value === "" ? null : value;
}

function normalizedText(value) {
  if (typeof value !== "string") return null;
  return (
    value
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/^\s*(?:\d+(?:\.\d+)*[.)]?|[ivxlcdm]+[.)]?)\s+/i, "")
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim()
      .toLowerCase() || null
  );
}

function textField(expected, detected) {
  const expectedValue = asNull(expected);
  const detectedValue = asNull(detected);
  if (expectedValue === null)
    return { expected: null, detected: detectedValue, status: "unassessed" };
  if (detectedValue === null) return { expected: expectedValue, detected: null, status: "missing" };
  return {
    expected: expectedValue,
    detected: detectedValue,
    status:
      normalizedText(expectedValue) === normalizedText(detectedValue) ? "matched" : "different",
  };
}

function yearField(expected, detected) {
  const expectedValue = asNull(expected);
  const detectedValue = asNull(detected);
  if (expectedValue === null)
    return { expected: null, detected: detectedValue, status: "unassessed" };
  if (detectedValue === null) return { expected: expectedValue, detected: null, status: "missing" };
  return {
    expected: expectedValue,
    detected: detectedValue,
    status: expectedValue === detectedValue ? "matched" : "different",
  };
}

function comparableArticleType(value) {
  const label = normalizedText(value);
  if (
    label === "research article" ||
    label === "original research article" ||
    label === "original article"
  )
    return "Research article";
  if (label === "review" || label === "review article") return "Review";
  if (label === "letter" || label === "correspondence") return "Letter / correspondence";
  return null;
}

function articleTypeField(expected, detected) {
  const expectedComparable = comparableArticleType(expected);
  if (expectedComparable === null) {
    return { expected: asNull(expected), detected: asNull(detected), status: "unassessed" };
  }
  if (asNull(detected) === null)
    return { expected: expectedComparable, detected: null, status: "missing" };
  return {
    expected: expectedComparable,
    detected,
    status:
      normalizedText(expectedComparable) === normalizedText(detected) ? "matched" : "different",
  };
}

function isReferenceHeading(heading) {
  return REFERENCE_HEADINGS.has(normalizedText(heading));
}

function sectionValues(result) {
  return Array.isArray(result.sections)
    ? result.sections.map((section) => ({
        heading: asNull(section?.heading),
        page: asNull(section?.page),
      }))
    : [];
}

function referenceField(sourceSections, result) {
  const expected = sourceSections.some((section) => isReferenceHeading(section?.heading));
  if (!expected)
    return {
      expected: null,
      detected: result.referencesCharacters !== null && result.referencesCharacters !== undefined,
      status: "unassessed",
    };
  const detected =
    result.referencesCharacters !== null && result.referencesCharacters !== undefined;
  return { expected: true, detected, status: detected ? "matched" : "missing" };
}

function headingFields(sourceSections, result) {
  const found = sectionValues(result);
  const used = new Set();
  return sourceSections
    .filter((section) => !isReferenceHeading(section?.heading))
    .map((section) => {
      const expected = asNull(section?.heading);
      const matchIndex =
        expected === null
          ? -1
          : found.findIndex(
              (candidate, index) =>
                !used.has(index) && normalizedText(candidate.heading) === normalizedText(expected),
            );
      if (matchIndex >= 0) used.add(matchIndex);
      const match = matchIndex < 0 ? null : found[matchIndex];
      return {
        expected,
        expectedPage: asNull(section?.page),
        detected: match?.heading ?? null,
        detectedPage: match?.page ?? null,
        status: expected === null ? "unassessed" : match ? "matched" : "missing",
      };
    });
}

function emptyTotals() {
  return { matched: 0, missing: 0, different: 0, unassessed: 0 };
}

function addStatus(totals, status) {
  totals[status] += 1;
}

function compare(raw, source) {
  if (!Array.isArray(raw.results)) fail("raw results must contain a results array");
  if (!Array.isArray(source.checks)) fail("source checks must contain a checks array");
  const rawByIndex = new Map();
  for (const result of raw.results) {
    if (rawByIndex.has(result.index)) fail(`duplicate raw manifest index ${result.index}`);
    rawByIndex.set(result.index, result);
  }
  const oracleIndexes = new Set();
  for (const check of source.checks) {
    if (oracleIndexes.has(check.index)) fail(`duplicate oracle manifest index ${check.index}`);
    oracleIndexes.add(check.index);
  }

  const totals = Object.fromEntries(
    ["title", "journal", "year", "articleType", "references", "headings"].map((field) => [
      field,
      emptyTotals(),
    ]),
  );
  const comparisons = source.checks.map((check) => {
    const result = rawByIndex.get(check.index);
    if (!result) fail(`oracle index ${check.index} is absent from raw results`);
    if (result.file !== check.file)
      fail(
        `path mismatch at manifest index ${check.index}: raw=${JSON.stringify(result.file)}, oracle=${JSON.stringify(check.file)}`,
      );
    const fields = {
      title: textField(check.title, result.title),
      journal: textField(check.journal, result.journal),
      year: yearField(check.year, result.year),
      articleType: articleTypeField(check.articleType, result.articleType),
      references: referenceField(check.mainSections ?? [], result),
      headings: headingFields(check.mainSections ?? [], result),
    };
    for (const field of ["title", "journal", "year", "articleType", "references"])
      addStatus(totals[field], fields[field].status);
    for (const heading of fields.headings) addStatus(totals.headings, heading.status);
    return {
      index: check.index,
      file: check.file,
      runnerStatus: asNull(result.status),
      oracle: {
        pdfPages: asNull(check.pdfPages),
        evidence: asNull(check.evidence),
        ambiguity: asNull(check.ambiguity),
      },
      detectedAvailableHeadings: sectionValues(result),
      fields,
    };
  });
  return {
    schemaVersion: 1,
    inputs: {
      rawGeneratedAt: asNull(raw.generatedAt),
      rawManifestSha256: asNull(raw.manifestSha256),
      rawBundleSha256: asNull(raw.bundleSha256),
      rawResultCount: raw.results.length,
      oracleSchemaVersion: asNull(source.schemaVersion),
      oracleCheckCount: source.checks.length,
    },
    oracle: {
      purpose: asNull(source.purpose),
      selection: source.selection ?? null,
    },
    methodology: {
      comparison:
        "Literal phrase checks after lowercasing, punctuation/diacritic removal, whitespace collapse, and printed leading heading-number removal. This is not semantic matching.",
      citation:
        "Title and journal require normalized literal equality. Year requires exact equality; no aliases or alternate dates are inferred.",
      articleType:
        "Only explicit source labels that map directly to the app taxonomy are scored. Manual classifications and outside taxonomies are unassessed.",
      references:
        "References uses the runner’s separate referencesCharacters stat. A source check without a References heading is unassessed, so these checks measure only expected-reference recall and do not estimate precision.",
      headings:
        "Each non-reference source heading is checked against headings available in the runner result. Page values are reported when available and otherwise null; these checks do not require page equality.",
      interpretation:
        "Read each oracle ambiguity note before treating a mismatch as an analyzer defect.",
    },
    totals,
    comparisons,
  };
}

async function main() {
  const [rawPath, sourcePath, comparisonPath] = process.argv.slice(2);
  if (!rawPath || !sourcePath || !comparisonPath || process.argv.length !== 5) {
    fail(
      "usage: node devel/compare_paper_source_checks.mjs <raw_results.json> <source_checks.json> <comparison.json>",
    );
  }
  const [rawText, sourceText] = await Promise.all([
    readFile(rawPath, "utf8"),
    readFile(sourcePath, "utf8"),
  ]);
  const comparison = compare(JSON.parse(rawText), JSON.parse(sourceText));
  await mkdir(dirname(comparisonPath), { recursive: true });
  await writeFile(comparisonPath, `${JSON.stringify(comparison, null, 2)}\n`);
  process.stdout.write(
    `Compared ${comparison.inputs.oracleCheckCount} oracle checks against ${comparison.inputs.rawResultCount} runner results.\n`,
  );
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
