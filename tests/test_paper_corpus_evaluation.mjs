import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const executeFile = promisify(execFile);
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const script = join(root, "devel", "evaluate_paper_corpus.mjs");

function raw() {
  return {
    generatedAt: "now",
    manifestSha256: "manifest",
    bundleSha256: "bundle",
    results: [
      {
        index: 1,
        pages: 4,
        figures: 1,
        tables: 0,
        sections: [{ heading: "Methods" }],
        referencesCharacters: 2,
        correspondingAuthors: ["One Author"],
        details: { outsideChart: ["Outside the chart: Supplementary Data, pages 25–31"] },
      },
      {
        index: 2,
        pages: null,
        figures: 0,
        tables: 1,
        sections: [],
        referencesCharacters: null,
        correspondingAuthors: [],
        details: { outsideChart: [] },
      },
    ],
  };
}

function comparison() {
  return {
    schemaVersion: 1,
    inputs: { rawManifestSha256: "manifest", rawBundleSha256: "bundle", rawGeneratedAt: "now" },
    comparisons: [{ index: 1 }, { index: 2 }],
    totals: {
      title: { matched: 1, missing: 1, different: 1 },
      journal: { matched: 0, missing: 0, different: 0 },
      year: { matched: 1, missing: 0, different: 0 },
      articleType: { matched: 1, missing: 0, different: 0 },
      headings: { matched: 2, missing: 1 },
    },
  };
}

test("evaluates exact and binary corpus facts with conservative denominators", async () => {
  const directory = await mkdtemp(join(tmpdir(), "paper-evaluation-"));
  const paths = Object.fromEntries(
    ["raw", "comparison", "pages", "labels", "output"].map((name) => [
      name,
      join(directory, `${name}.json`),
    ]),
  );
  try {
    await Promise.all([
      writeFile(paths.raw, JSON.stringify(raw())),
      writeFile(paths.comparison, JSON.stringify(comparison())),
      writeFile(
        paths.pages,
        JSON.stringify({
          manifestSha256: "manifest",
          tool: "pdfinfo",
          checks: [
            { index: 1, pages: 4 },
            { index: 2, pages: 3 },
          ],
        }),
      ),
      writeFile(
        paths.labels,
        JSON.stringify({
          checks: [
            {
              index: 1,
              figures: 1,
              tables: 0,
              methods: true,
              references: true,
              supplement: true,
              correspondingAuthor: true,
            },
            {
              index: 2,
              figures: 1,
              tables: 1,
              methods: false,
              references: false,
              supplement: false,
              correspondingAuthor: false,
            },
          ],
        }),
      ),
    ]);
    await executeFile(process.execPath, [
      script,
      paths.raw,
      paths.comparison,
      paths.pages,
      paths.output,
      paths.labels,
    ]);
    const output = JSON.parse(await readFile(paths.output, "utf8"));
    assert.deepEqual(output.metrics.pageCount.confusion, {
      truePositive: 1,
      falsePositive: 0,
      falseNegative: 1,
      trueNegative: null,
    });
    assert.equal(output.metrics.pageCount.precision, 1);
    assert.equal(output.metrics.pageCount.recall, 0.5);
    assert.equal(output.metrics.pageCount.specificity, null);
    assert.deepEqual(output.metrics.title.confusion, {
      truePositive: 1,
      falsePositive: 1,
      falseNegative: 2,
      trueNegative: null,
    });
    assert.equal(output.metrics.mainFigures.confusion.falseNegative, 1);
    assert.equal(output.metrics.mainTables.specificity, 1);
    assert.equal(output.metrics.methodsHeading.specificity, 1);
    assert.equal(output.metrics.references.specificity, 1);
    assert.equal(output.metrics.supplement.specificity, 1);
    assert.equal(output.metrics.correspondingAuthor.specificity, 1);
    assert.equal(output.metrics.headingRecall.precision, null);
    assert.equal(output.metrics.headingRecall.recall, 2 / 3);
  } finally {
    await rm(directory, { force: true, recursive: true });
  }
});

test("rejects stale source comparison provenance", async () => {
  const directory = await mkdtemp(join(tmpdir(), "paper-evaluation-stale-"));
  const paths = Object.fromEntries(
    ["raw", "comparison", "pages", "labels", "output"].map((name) => [
      name,
      join(directory, `${name}.json`),
    ]),
  );
  try {
    const stale = comparison();
    stale.inputs.rawBundleSha256 = "stale";
    await Promise.all([
      writeFile(paths.raw, JSON.stringify(raw())),
      writeFile(paths.comparison, JSON.stringify(stale)),
      writeFile(
        paths.pages,
        JSON.stringify({
          manifestSha256: "manifest",
          checks: [
            { index: 1, pages: 4 },
            { index: 2, pages: 3 },
          ],
        }),
      ),
      writeFile(paths.labels, JSON.stringify({ checks: [{ index: 1, figures: null }] })),
    ]);
    await assert.rejects(
      executeFile(process.execPath, [
        script,
        paths.raw,
        paths.comparison,
        paths.pages,
        paths.output,
        paths.labels,
      ]),
      /comparison bundle hash does not match raw results/,
    );
  } finally {
    await rm(directory, { force: true, recursive: true });
  }
});

test("uses null metrics when a binary denominator has no positives", async () => {
  const directory = await mkdtemp(join(tmpdir(), "paper-evaluation-zero-"));
  const paths = Object.fromEntries(
    ["raw", "comparison", "pages", "labels", "output"].map((name) => [
      name,
      join(directory, `${name}.json`),
    ]),
  );
  try {
    const noFigures = raw();
    noFigures.results = [noFigures.results[1]];
    noFigures.results[0].index = 1;
    const source = comparison();
    source.comparisons = [{ index: 1 }];
    await Promise.all([
      writeFile(paths.raw, JSON.stringify(noFigures)),
      writeFile(paths.comparison, JSON.stringify(source)),
      writeFile(
        paths.pages,
        JSON.stringify({ manifestSha256: "manifest", checks: [{ index: 1, pages: 3 }] }),
      ),
      writeFile(paths.labels, JSON.stringify({ checks: [{ index: 1, figures: 0 }] })),
    ]);
    await executeFile(process.execPath, [
      script,
      paths.raw,
      paths.comparison,
      paths.pages,
      paths.output,
      paths.labels,
    ]);
    const output = JSON.parse(await readFile(paths.output, "utf8"));
    assert.equal(output.metrics.mainFigures.precision, null);
    assert.equal(output.metrics.mainFigures.recall, null);
    assert.equal(output.metrics.mainFigures.specificity, 1);
  } finally {
    await rm(directory, { force: true, recursive: true });
  }
});

test("evaluates structural labels without unrelated comparison inputs", async () => {
  const directory = await mkdtemp(join(tmpdir(), "paper-evaluation-structural-"));
  const paths = Object.fromEntries(
    ["raw", "labels", "output"].map((name) => [name, join(directory, `${name}.json`)]),
  );
  try {
    const structuralRaw = raw();
    structuralRaw.results[0].sections = [{ heading: "Experimental Restoration Procedures" }];
    structuralRaw.results[0].details.outsideChart = [
      "Outside the chart: Supplementary Material for Online Only, pages 25–31",
    ];
    structuralRaw.results[1].sections = [{ heading: "Procedures and Results" }];
    await Promise.all([
      writeFile(paths.raw, JSON.stringify(structuralRaw)),
      writeFile(
        paths.labels,
        JSON.stringify({
          checks: [
            { index: 1, figures: 1, methods: true, supplement: true },
            { index: 2, methods: true },
          ],
        }),
      ),
    ]);
    await executeFile(process.execPath, [
      script,
      "--structural-only",
      paths.raw,
      paths.output,
      paths.labels,
    ]);
    const output = JSON.parse(await readFile(paths.output, "utf8"));
    assert.equal(output.metrics.figureCount.recall, 1);
    assert.equal(output.metrics.methodsHeading.recall, 1);
    assert.equal(output.metrics.supplement.recall, 1);
    assert.equal("pageCount" in output.metrics, false);
  } finally {
    await rm(directory, { force: true, recursive: true });
  }
});
