/* Compare a frozen full-corpus benchmark with a later evaluation summary. */
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

const MEASURE_NAMES = ["precision", "recall", "sensitivity", "specificity"];

function fail(message) {
  throw new Error(`full corpus benchmark comparison: ${message}`);
}

function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stableValue(value) {
  if (Array.isArray(value)) return value.map(stableValue);
  if (!isObject(value)) return value;
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, stableValue(value[key])]),
  );
}

function sha256(value) {
  return createHash("sha256")
    .update(JSON.stringify(stableValue(value)))
    .digest("hex");
}

function nonEmptyString(value) {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

function metricMap(summary, description) {
  if (!isObject(summary) || !isObject(summary.metrics) || !isObject(summary.metrics.metrics))
    fail(`${description} must contain metrics.metrics`);
  const metrics = { ...summary.metrics.metrics };
  if (isObject(metrics.articleTypeAllCategories)) {
    delete metrics.articleType;
    metrics.articleType = metrics.articleTypeAllCategories;
    delete metrics.articleTypeAllCategories;
  }
  if (Object.keys(metrics).length === 0) fail(`${description} has no metrics`);
  return metrics;
}

function explicitDefinitionHash(summary, benchmark) {
  return (
    nonEmptyString(summary.metricDefinitionsSha256) ??
    nonEmptyString(summary.provenance?.metricDefinitionsSha256) ??
    nonEmptyString(benchmark.metricDefinitionsSha256)
  );
}

function fingerprint(summary, benchmark, description) {
  if (!isObject(summary) || !isObject(summary.provenance))
    fail(`${description} must contain provenance`);
  const manifestSha256 = nonEmptyString(summary.provenance.manifestSha256);
  const sourceLabelFilesSha256 = nonEmptyString(summary.provenance.sourceLabelFilesSha256);
  if (manifestSha256 === null) fail(`${description} is missing provenance.manifestSha256`);
  if (sourceLabelFilesSha256 === null)
    fail(`${description} is missing provenance.sourceLabelFilesSha256`);
  const metrics = metricMap(summary, description);
  return {
    manifestSha256,
    sourceLabelFilesSha256,
    rawResultCount: summary.provenance.rawResultCount ?? null,
    explicitDefinitionHash: explicitDefinitionHash(summary, benchmark),
    metricSchemaSha256: sha256({
      summarySchemaVersion: summary.schemaVersion ?? null,
      summaryMethodology: summary.methodology ?? null,
      evaluationSchemaVersion: summary.metrics.schemaVersion ?? null,
      evaluationMethodology: summary.metrics.methodology ?? null,
      metricNames: Object.keys(metrics).sort(),
    }),
  };
}

function sameKeys(left, right) {
  const leftKeys = Object.keys(left).sort();
  const rightKeys = Object.keys(right).sort();
  return JSON.stringify(leftKeys) === JSON.stringify(rightKeys);
}

function requireComparable(baseline, candidate, baselineMetrics, candidateMetrics) {
  for (const key of [
    "manifestSha256",
    "sourceLabelFilesSha256",
    "rawResultCount",
    "metricSchemaSha256",
  ]) {
    if (baseline[key] !== candidate[key])
      fail(`scope mismatch: ${key} differs between the benchmark and candidate summary`);
  }
  if (baseline.explicitDefinitionHash !== candidate.explicitDefinitionHash)
    fail("scope mismatch: metricDefinitionsSha256 differs or is unavailable on only one summary");
  if (!sameKeys(baselineMetrics, candidateMetrics))
    fail("scope mismatch: metric fields differ between the benchmark and candidate summary");
}

function numberOrNull(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function percentagePointDelta(oldValue, newValue) {
  if (oldValue === null || newValue === null) return null;
  return Math.round((newValue - oldValue) * 100 * 1_000_000_000) / 1_000_000_000;
}

function metricComparison(previous, next) {
  const comparison = {
    support: {
      old: {
        evaluated: previous.evaluated ?? previous.assessed ?? null,
        positive: previous.positiveSupport ?? null,
        negative: previous.negativeSupport ?? null,
      },
      new: {
        evaluated: next.evaluated ?? next.assessed ?? null,
        positive: next.positiveSupport ?? null,
        negative: next.negativeSupport ?? null,
      },
    },
  };
  for (const measure of MEASURE_NAMES) {
    const oldValue = numberOrNull(previous[measure]);
    const newValue = numberOrNull(next[measure]);
    comparison[measure] = {
      old: oldValue,
      new: newValue,
      percentagePointDelta: percentagePointDelta(oldValue, newValue),
    };
  }
  return comparison;
}

async function readJson(path, description) {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    fail(`cannot read ${description} ${path}: ${error.message}`);
  }
}

async function main() {
  const [benchmarkPath, candidatePath, snapshotKey = "current"] = process.argv.slice(2);
  if (!benchmarkPath || !candidatePath)
    fail(
      "usage: node devel/compare_full_corpus_benchmark.mjs <benchmark_luna_v1.json> <new_full_summary.json> [snapshot-key]",
    );
  const [benchmark, candidate] = await Promise.all([
    readJson(benchmarkPath, "benchmark"),
    readJson(candidatePath, "candidate summary"),
  ]);
  if (!isObject(benchmark) || !isObject(benchmark.snapshots))
    fail("benchmark must contain snapshots");
  const baselineSummary = benchmark.snapshots[snapshotKey];
  if (!isObject(baselineSummary)) fail(`benchmark snapshot ${snapshotKey} is unavailable`);

  const baselineMetrics = metricMap(baselineSummary, `benchmark snapshot ${snapshotKey}`);
  const candidateMetrics = metricMap(candidate, "candidate summary");
  const baselineFingerprint = fingerprint(
    baselineSummary,
    benchmark,
    `benchmark snapshot ${snapshotKey}`,
  );
  const candidateFingerprint = fingerprint(candidate, benchmark, "candidate summary");
  requireComparable(baselineFingerprint, candidateFingerprint, baselineMetrics, candidateMetrics);

  const metrics = Object.fromEntries(
    Object.keys(baselineMetrics)
      .sort()
      .map((name) => [name, metricComparison(baselineMetrics[name], candidateMetrics[name])]),
  );
  process.stdout.write(
    `${JSON.stringify(
      {
        schemaVersion: 1,
        comparedSnapshot: snapshotKey,
        baselineFingerprint,
        candidateFingerprint,
        metrics,
      },
      null,
      2,
    )}\n`,
  );
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
