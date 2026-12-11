import assert from "node:assert/strict";
import test from "node:test";

import { analyzePaper } from "../src/analyze_paper.ts";
import { findJournalMetric } from "../src/journal_metrics.ts";
import { findCitation } from "../src/paper_citation.ts";

const catalog = {
  citationSource: "OpenAlex",
  snapshotDate: "2026-10-14",
  citationYear: 2025,
  journals: [
    { id: "S1", title: "Mycology", issns: ["21501203", "21501211"], value: 1 },
    { id: "S2", title: "Revue de Biologie", issns: ["50000002"], value: 2 },
    { id: "S3", title: "Methodology", issns: ["40000003"], value: 3 },
    { id: "S4", title: "Methodology", issns: ["40000004"], value: 4 },
    { id: "S5", title: "\u0421\u0435\u0440\u0438\u044f 9", issns: [], value: 1 },
  ],
};

function page(texts, number = 1) {
  return texts.map((text, index) => ({ page: number, text, x: 20, y: 720 - index * 12, size: 10 }));
}

test("a numbered single-word journal footer supplies the issue year over online dates", () => {
  const opening = page([
    "Published online 12 March 2019",
    "Received 20 July 2018",
    "This title describes a new experiment",
    "Copyright 2019",
  ]);
  const secondPage = page(
    [...Array(10).fill("A sentence of the paper body appears here."), "12 Mycology 7 (2020) 5-16"],
    2,
  );
  const citation = findCitation([...opening, ...secondPage], {}, catalog);

  assert.equal(citation.journal, "Mycology");
  assert.equal(citation.year, 2020);
});

test("normalizes a journal title at the start of a dated volume header", () => {
  const lines = page(["Revue de Biologie | Vol. 86 | April 2022 | 837-849"]);
  assert.equal(findCitation(lines, {}, catalog).journal, "Revue de Biologie");
  assert.equal(findCitation(lines, {}, catalog).year, 2022);
});

test("a bare catalog title, a body citation, and an ambiguous title are insufficient", () => {
  const lines = page([
    "Mycology describes the study of fungi.",
    "Methodology 7 (2020)",
    "9 7 (2020)",
    ...Array(9).fill("Body text."),
    "Revue de Biologie 2020",
    ...Array(9).fill("Body text."),
  ]);
  assert.equal(findCitation(lines, {}, catalog).journal, undefined);
});

test("an abbreviated venue can supply the issue year without supplying a journal name", () => {
  const lines = page(["J Mol Evol (1990) 30:509-513", "Published online 1989"]);
  const citation = findCitation(lines, {}, catalog);
  assert.equal(citation.journal, undefined);
  assert.equal(citation.year, 1990);
});

test("a running volume header supplies its year before a decorative dash", () => {
  const lines = page(["Journal of Applied Crystallography, Vol. 16, 1983 - - Connolly"], 2);
  assert.equal(findCitation(lines, {}).year, 1983);
});

test("interprets a misencoded copyright glyph only beside an explicit rights statement", () => {
  const lines = page(["# 2010 Publisher Inc.", "All rights reserved."]);
  assert.equal(findCitation(lines, {}).year, 2010);
  assert.equal(findCitation(lines.slice(0, 1), {}).year, undefined);
});

test("printed ISSNs establish the journal and disambiguate shared catalog records", () => {
  const report = analyzePaper(
    {
      lines: page(["Mycology 7 (2019) 5-16", "pISSN 4000-0004", "Publication date: 2020"]),
      metadata: {},
      pageCount: 1,
      textlessPages: [],
    },
    catalog,
  );

  assert.equal(report.journal, "Methodology");
  assert.equal(report.year, 2020);
  assert.equal(findJournalMetric(catalog, report)?.value, 4);
});

test("print and electronic ISSN labels on the same line contribute to one match", () => {
  const report = analyzePaper(
    {
      lines: page(["ISSN (print) 2150-1203, eISSN 2150-1211"]),
      metadata: {},
      pageCount: 1,
      textlessPages: [],
    },
    catalog,
  );
  assert.deepEqual(report.issns, ["2150-1203", "2150-1211"]);
  assert.equal(report.journal, "Mycology");
});

test("issue evidence works without the catalog and volume numbers cannot supply a year", () => {
  const lines = page(["Published online 2013", "Nucleic Acids Research Volume 42 January 2014"]);
  assert.equal(findCitation(lines, {}).year, 2014);
  assert.equal(
    findCitation(page(["Nucleic Acids Research Volume 2022", "Received January 2019"]), {}).year,
    undefined,
  );
});

test("a reference to another journal cannot supply the article's issue year", () => {
  const lines = [
    ...page(["Mycology", "ISSN 2150-1203", "Published online 2020"]),
    ...page(["Bibliography", "Other Journal, Volume 45, 1985"], 2),
  ];
  const report = analyzePaper({ lines, metadata: {}, pageCount: 2, textlessPages: [] }, catalog);

  assert.equal(report.journal, "Mycology");
  assert.equal(report.year, 2020);
});
