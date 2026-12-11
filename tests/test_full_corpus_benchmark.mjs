import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const executeFile = promisify(execFile);
const root = fileURLToPath(new URL("..", import.meta.url));
const script = join(root, "devel", "compare_full_corpus_benchmark.mjs");

function summary({ manifest = "manifest", labels = "labels", precision = 0.8 } = {}) {
  return {
    schemaVersion: 1,
    methodology: { binary: "fixture method" },
    provenance: { manifestSha256: manifest, sourceLabelFilesSha256: labels, rawResultCount: 847 },
    metrics: {
      schemaVersion: 1,
      methodology: { binary: "fixture method" },
      metrics: {
        articleType: { precision: 0, recall: 0, sensitivity: 0, specificity: null },
        articleTypeAllCategories: {
          assessed: 10,
          positiveSupport: 10,
          negativeSupport: null,
          precision,
          recall: 0.7,
          sensitivity: 0.7,
          specificity: null,
        },
        methodsHeading: {
          evaluated: 12,
          positiveSupport: 8,
          negativeSupport: 4,
          precision: 0.75,
          recall: 0.6,
          sensitivity: 0.6,
          specificity: 0.9,
        },
      },
    },
  };
}

test("compares the selected snapshot and prefers all-category article type scores", async () => {
  const directory = await mkdtemp(join(tmpdir(), "full-corpus-benchmark-"));
  try {
    const benchmarkPath = join(directory, "benchmark.json");
    const candidatePath = join(directory, "candidate.json");
    await writeFile(
      benchmarkPath,
      JSON.stringify({ schemaVersion: 1, snapshots: { baseline: summary(), current: summary() } }),
    );
    await writeFile(candidatePath, JSON.stringify(summary({ precision: 0.9 })));
    const { stdout } = await executeFile(process.execPath, [script, benchmarkPath, candidatePath]);
    const result = JSON.parse(stdout);
    assert.equal(result.comparedSnapshot, "current");
    assert.deepEqual(result.metrics.articleType.support.old, {
      evaluated: 10,
      positive: 10,
      negative: null,
    });
    assert.equal(result.metrics.articleType.precision.old, 0.8);
    assert.equal(result.metrics.articleType.precision.new, 0.9);
    assert.equal(result.metrics.articleType.precision.percentagePointDelta, 10);
    assert.equal(result.metrics.articleType.specificity.percentagePointDelta, null);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("rejects a candidate with a different ordered label-shard fingerprint", async () => {
  const directory = await mkdtemp(join(tmpdir(), "full-corpus-benchmark-"));
  try {
    const benchmarkPath = join(directory, "benchmark.json");
    const candidatePath = join(directory, "candidate.json");
    await writeFile(benchmarkPath, JSON.stringify({ snapshots: { current: summary() } }));
    await writeFile(candidatePath, JSON.stringify(summary({ labels: "different-labels" })));
    await assert.rejects(
      executeFile(process.execPath, [script, benchmarkPath, candidatePath]),
      /sourceLabelFilesSha256 differs/,
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
