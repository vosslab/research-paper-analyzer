import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const executeFile = promisify(execFile);
const repositoryRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const reportScript = join(repositoryRoot, "devel", "report_paper_corpus.mjs");

test("corpus report preserves availability and safely exports report rows", async () => {
  const scratchDirectory = await mkdtemp(join(tmpdir(), "paper-corpus-report-"));
  const rawResultsPath = join(scratchDirectory, "results.json");
  const outputDirectory = join(scratchDirectory, "report");
  const basenamesOutputDirectory = join(scratchDirectory, "report-basenames");
  const unsafeTitle = '=SUM(1,1) <unsafe> & "quoted"';
  const results = {
    generatedAt: "2026-12-11T00:00:00Z",
    manifestSha256: "manifest",
    bundleSha256: "bundle",
    elapsedMs: 0,
    externalRequests: [],
    results: [
      {
        index: 1,
        file: "/Users/vosslab/Documents/articles/complete.pdf",
        status: "complete",
        message: "Analysis complete for /Users/vosslab/Documents/articles/complete.pdf",
        title: unsafeTitle,
        journal: "Example Journal",
        year: 2026,
        articleType: "Research article",
        pages: 4,
        figures: 0,
        tables: null,
        totalCharacters: 0,
        referencesCharacters: null,
        sections: [{ heading: "Methods", characters: 12, page: 2, endPage: 2 }],
        correspondingAuthors: [],
        affiliationLocation: null,
        affiliationCountries: [],
        studySites: [],
        textlessPages: 0,
        elapsedMs: 0,
      },
      {
        index: 2,
        file: "/Users/vosslab/Documents/articles/image-only.pdf",
        status: "error",
        message: "No selectable text",
        title: null,
        journal: null,
        year: null,
        articleType: null,
        pages: null,
        figures: null,
        tables: null,
        totalCharacters: null,
        referencesCharacters: null,
        sections: [],
        correspondingAuthors: [],
        affiliationLocation: null,
        affiliationCountries: [],
        studySites: [],
        textlessPages: null,
        elapsedMs: null,
      },
      {
        index: 3,
        file: "/Users/vosslab/Documents/articles/partly-image-only.pdf",
        status: "partial",
        message: "Generic partial text status",
        title: "Partial paper",
        journal: "Example Journal",
        year: 2026,
        articleType: null,
        pages: 5,
        figures: null,
        tables: null,
        totalCharacters: null,
        referencesCharacters: null,
        sections: [],
        correspondingAuthors: [],
        affiliationLocation: null,
        affiliationCountries: [],
        studySites: [],
        textlessPages: 1,
        elapsedMs: null,
        details: {
          textlessPageMessage: "Page 4 is image-only, so its text was unavailable.",
        },
      },
    ],
  };

  try {
    await writeFile(rawResultsPath, JSON.stringify(results), "utf8");
    await executeFile(process.execPath, [reportScript, rawResultsPath, outputDirectory]);

    const [html, csv] = await Promise.all([
      readFile(join(outputDirectory, "index.html"), "utf8"),
      readFile(join(outputDirectory, "papers.csv"), "utf8"),
    ]);

    assert.match(html, /complete\.pdf/);
    assert.match(html, /image-only\.pdf/);
    assert.match(html, /partly-image-only\.pdf/);
    assert.match(html, /<td>0<\/td><td>Unavailable<\/td>/);
    assert.match(html, /=SUM\(1,1\) &lt;unsafe&gt; &amp; &quot;quoted&quot;/);
    assert.match(html, /Page 4 is image-only, so its text was unavailable\./);
    assert.doesNotMatch(html, /Generic partial text status/);
    assert.doesNotMatch(html, /<unsafe>/);
    assert.match(html, /File<\/dt><dd>\/Users\/vosslab\/Documents\/articles\/complete\.pdf/);
    assert.doesNotMatch(html, /Analysis complete for \/Users\/vosslab/);

    const csvRows = csv.trimEnd().split("\n");
    assert.equal(csvRows.length, 4);
    assert.match(
      csvRows[1],
      /^"1","\/Users\/vosslab\/Documents\/articles\/complete\.pdf","complete",/,
    );
    assert.match(
      csvRows[2],
      /^"2","\/Users\/vosslab\/Documents\/articles\/image-only\.pdf","error",/,
    );
    assert.match(
      csvRows[3],
      /^"3","\/Users\/vosslab\/Documents\/articles\/partly-image-only\.pdf","partial",/,
    );
    assert.match(csvRows[1], /"'=SUM\(1,1\) <unsafe> & ""quoted"""/);
    assert.match(csvRows[3], /"Page 4 is image-only, so its text was unavailable\."/);
    assert.doesNotMatch(csvRows[3], /Generic partial text status/);

    await executeFile(process.execPath, [
      reportScript,
      "--basenames",
      rawResultsPath,
      basenamesOutputDirectory,
    ]);
    const [basenamesHtml, basenamesCsv] = await Promise.all([
      readFile(join(basenamesOutputDirectory, "index.html"), "utf8"),
      readFile(join(basenamesOutputDirectory, "papers.csv"), "utf8"),
    ]);
    assert.doesNotMatch(basenamesHtml, /\/Users\/vosslab/);
    assert.doesNotMatch(basenamesCsv, /\/Users\/vosslab/);
    assert.match(basenamesHtml, /File<\/dt><dd>complete\.pdf<\/dd>/);
    assert.match(basenamesCsv, /^"1","complete\.pdf","complete",/m);
  } finally {
    await rm(scratchDirectory, { force: true, recursive: true });
  }
});
