import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const executeFile = promisify(execFile);
const root = fileURLToPath(new URL("..", import.meta.url));
const script = join(root, "devel", "evaluate_full_paper_corpus.mjs");
const paperCount = 847;
const shardSize = 34;

function fixture() {
  const manifest = Array.from(
    { length: paperCount },
    (_, index) => `/private/corpus/paper-${index + 1}.pdf`,
  );
  const labels = manifest.map((file, index) => ({
    index: index + 1,
    title: `Paper title ${index + 1}`,
    journal: "Example Journal",
    year: 2020,
    articleType:
      index === 0 ? "Thesis / dissertation" : index === 1 ? "Other: Mini Review" : "Review",
    figures: 1,
    tables: 0,
    methods: true,
    references: true,
    supplement: false,
    correspondingAuthor: false,
    mainSections: [{ heading: "Introduction", page: 1 }],
    evidence: "PDF page 1 contains the cited value.",
    review: "Whole PDF reviewed; readable text and captions inspected.",
  }));
  const raw = {
    generatedAt: "fixture time",
    manifestSha256: createHash("sha256")
      .update(`${manifest.join("\n")}\n`)
      .digest("hex"),
    bundleSha256: "fixture bundle",
    results: manifest.map((file, index) => ({
      index: index + 1,
      file,
      status: "complete",
      title: `Paper title ${index + 1}`,
      journal: "Example Journal",
      year: 2020,
      articleType: index === 0 ? "Thesis / dissertation" : "Review",
      pages: 5,
      figures: 1,
      tables: 0,
      sections: [{ heading: "Introduction", page: 1 }],
      referencesCharacters: 10,
      correspondingAuthors: [],
      details: { outsideChart: [] },
    })),
  };
  const pageReference = {
    manifestSha256: raw.manifestSha256,
    tool: "fixture pdfinfo",
    checks: manifest.map((_, index) => ({ index: index + 1, pages: 5 })),
  };
  return { manifest, labels, raw, pageReference };
}

function includeSourceBasenames({ manifest, labels }) {
  for (const [index, label] of labels.entries()) {
    label.sourceBasename = basename(manifest[index]);
  }
}

async function writeFixture(directory, data, omitLastLabel = false) {
  const manifestPath = join(directory, "manifest.txt");
  const rawPath = join(directory, "raw.json");
  const pagesPath = join(directory, "pages.json");
  const labelsDirectory = join(directory, "labels");
  const outputDirectory = join(directory, "out");
  await mkdir(labelsDirectory);
  await Promise.all([
    writeFile(manifestPath, `${data.manifest.join("\n")}\n`),
    writeFile(rawPath, JSON.stringify(data.raw)),
    writeFile(pagesPath, JSON.stringify(data.pageReference)),
  ]);
  for (let shard = 0; shard < 25; shard += 1) {
    const start = shard * shardSize;
    const end = Math.min(start + shardSize, paperCount);
    const checks = data.labels.slice(start, end);
    if (omitLastLabel && shard === 24) checks.pop();
    await writeFile(
      join(labelsDirectory, `A${String(shard + 1).padStart(2, "0")}.json`),
      JSON.stringify({ checks }),
    );
  }
  return { manifestPath, rawPath, pagesPath, labelsDirectory, outputDirectory };
}

test("scores the full manifest and preserves explicit non-article type labels", async () => {
  const directory = await mkdtemp(join(tmpdir(), "full-paper-evaluation-"));
  try {
    const data = fixture();
    data.labels[2].articleType = "Other: Technical Note";
    data.raw.results[2].articleType = "Technical note";
    const paths = await writeFixture(directory, data);
    await executeFile(process.execPath, [
      script,
      paths.manifestPath,
      paths.rawPath,
      paths.pagesPath,
      paths.labelsDirectory,
      paths.outputDirectory,
    ]);
    const summary = JSON.parse(await readFile(join(paths.outputDirectory, "summary.json"), "utf8"));
    const csv = await readFile(join(paths.outputDirectory, "paper_scores.csv"), "utf8");
    const perPaper = JSON.parse(
      await readFile(join(paths.outputDirectory, "paper_scores.json"), "utf8"),
    );
    assert.equal(summary.provenance.rawResultCount, paperCount);
    assert.equal(summary.provenance.sourceLabelCount, paperCount);
    assert.deepEqual(summary.metrics.metrics.articleTypeAllCategories, {
      assessed: paperCount,
      unknown: 0,
      matched: paperCount,
      missing: 0,
      different: 0,
      reported: paperCount,
      positiveSupport: paperCount,
      negativeSupport: null,
      confusion: {
        truePositive: paperCount,
        falsePositive: 0,
        falseNegative: 0,
        trueNegative: null,
      },
      precision: 1,
      recall: 1,
      sensitivity: 1,
      specificity: null,
      accuracy: 1,
      reportableRate: 1,
    });
    assert.match(csv, /Paper title 1/);
    assert.match(csv, /Thesis \/ dissertation/);
    assert.equal(perPaper.length, paperCount);
    assert.equal(perPaper[0].figures_presence_outcome, "TP");
    assert.equal(perPaper[1].article_type_expected, "Other: Mini Review");
    assert.equal(perPaper[1].article_type_status, "matched");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("rejects incomplete source-label coverage", async () => {
  const directory = await mkdtemp(join(tmpdir(), "full-paper-evaluation-"));
  try {
    const paths = await writeFixture(directory, fixture(), true);
    await assert.rejects(
      executeFile(process.execPath, [
        script,
        paths.manifestPath,
        paths.rawPath,
        paths.pagesPath,
        paths.labelsDirectory,
        paths.outputDirectory,
      ]),
      /expected 847 labels, found 846/,
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("rejects missing or conflicting source identities before scoring", async (t) => {
  const cases = [
    {
      name: "basename from an adjacent manifest row",
      fields: { sourceBasename: "paper-342.pdf" },
      error:
        /label row 341 sourceBasename "paper-342\.pdf" does not match manifest basename "paper-341\.pdf"/,
    },
    {
      name: "omitted basename in a corpus with basename bindings",
      fields: { sourceBasename: undefined },
      error: /label row 341 is missing sourceBasename/,
    },
    {
      name: "same basename at a different path",
      fields: { file: "/other/corpus/paper-341.pdf" },
      error: /label row 341 file does not match manifest path/,
    },
  ];
  for (const { name, fields, error } of cases) {
    await t.test(name, async () => {
      const directory = await mkdtemp(join(tmpdir(), "full-paper-evaluation-"));
      try {
        const data = fixture();
        includeSourceBasenames(data);
        Object.assign(data.labels[340], fields);
        const paths = await writeFixture(directory, data);
        await assert.rejects(
          executeFile(process.execPath, [
            script,
            paths.manifestPath,
            paths.rawPath,
            paths.pagesPath,
            paths.labelsDirectory,
            paths.outputDirectory,
          ]),
          error,
        );
      } finally {
        await rm(directory, { recursive: true, force: true });
      }
    });
  }
});

test("uses aggregate Methods and supplement predicates for each paper and scores explicit formats", async () => {
  const data = fixture();
  includeSourceBasenames(data);
  data.labels[0].file = data.manifest[0];
  data.labels[0].articleType = "Review";
  data.labels[0].supplement = true;
  data.raw.results[0].articleType = "Undetermined";
  data.raw.results[0].sections = [{ heading: "Methods Summary", page: 2 }];
  data.raw.results[0].details.outsideChart = [
    "Outside the chart: Supplementary Material for Online Only, pages 25-31",
  ];

  data.labels[1].articleType = "Review";
  data.raw.results[1].articleType = "Likely research article";
  data.raw.results[1].sections = [{ heading: "Procedures and Results", page: 2 }];
  data.raw.results[1].details.outsideChart = ["Outside the chart: Supplementary Data, page 26"];

  data.labels[2].articleType = "Review";
  data.raw.results[2].articleType = "Research article";
  data.labels[2].mainSections = [
    { heading: "Introduction", page: 1 },
    { heading: "1. Introduction", page: 1 },
  ];

  const directory = await mkdtemp(join(tmpdir(), "full-paper-evaluation-rules-"));
  try {
    const paths = await writeFixture(directory, data);
    await executeFile(process.execPath, [
      script,
      paths.manifestPath,
      paths.rawPath,
      paths.pagesPath,
      paths.labelsDirectory,
      paths.outputDirectory,
    ]);
    const summary = JSON.parse(await readFile(join(paths.outputDirectory, "summary.json"), "utf8"));
    const perPaper = JSON.parse(
      await readFile(join(paths.outputDirectory, "paper_scores.json"), "utf8"),
    );
    const structural = summary.metrics.metrics;

    assert.equal(perPaper[0].methods_detected, true);
    assert.equal(perPaper[0].supplement_detected, true);
    assert.equal(perPaper[0].article_type_detected, "Undetermined");
    assert.equal(perPaper[0].article_type_status, "missing");
    assert.equal(perPaper[1].methods_detected, true);
    assert.equal(perPaper[1].supplement_detected, true);
    assert.equal(perPaper[1].article_type_detected, "Likely research article");
    assert.equal(perPaper[2].headings_matched, 1);
    assert.equal(perPaper[2].headings_missing, 1);
    assert.equal(perPaper[1].article_type_status, "missing");
    assert.equal(structural.methodsHeading.confusion.truePositive, 2);
    assert.equal(structural.supplement.confusion.truePositive, 1);
    assert.equal(structural.supplement.confusion.falsePositive, 1);
    assert.equal(structural.headingRecall.evaluated, paperCount + 1);
    assert.equal(structural.headingRecall.confusion.truePositive, paperCount - 2);
    assert.equal(structural.headingRecall.confusion.falseNegative, 3);
    assert.deepEqual(structural.articleTypeAllCategories.confusion, {
      truePositive: paperCount - 3,
      falsePositive: 1,
      falseNegative: 3,
      trueNegative: null,
    });
    assert.equal(structural.articleTypeAllCategories.missing, 2);
    assert.equal(structural.articleTypeAllCategories.different, 1);
    assert.equal(
      structural.articleTypeAllCategories.precision,
      (paperCount - 3) / (paperCount - 2),
    );
    assert.equal(structural.articleTypeAllCategories.recall, (paperCount - 3) / paperCount);
    assert.equal(structural.articleTypeAllCategories.reportableRate, (paperCount - 2) / paperCount);
    assert.equal(structural.articleTypeAllCategories.specificity, null);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
