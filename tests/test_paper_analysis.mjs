import assert from "node:assert/strict";
import test from "node:test";

import { analyzePaper } from "../src/analyze_paper.ts";

function makePdf(lines) {
  return {
    pageCount: 4,
    textlessPages: [],
    lines,
    metadata: {},
  };
}

function line(page, text, size = 10) {
  return { page, text, x: 20, y: 700, size };
}

test("separates references and preserves a combined Results heading", () => {
  const report = analyzePaper(
    makePdf([
      line(1, "A study of cells", 18),
      line(1, "Introduction", 14),
      line(1, "Background text"),
      line(1, "Experimental Procedures", 14),
      line(2, "Cells were cultured and measured."),
      line(2, "Results and Discussion", 14),
      line(2, "We measured insulin release."),
      line(3, "References", 14),
      line(3, "1. Example citation"),
    ]),
  );

  assert.deepEqual(
    report.sections.map((section) => section.heading),
    ["Introduction", "Experimental Procedures", "Results and Discussion"],
  );
  assert.equal(report.references?.heading, "References");
  assert.ok(report.totalCharacters > report.references.characters);
});

test("counts caption labels once and leaves supplements out of main article counts", () => {
  const report = analyzePaper(
    makePdf([
      line(1, "Results", 14),
      line(1, "Figure 2. We measured protein concentration."),
      line(1, "Figure 2 continued. More detail."),
      line(2, "Fig. S1. Supplementary experiment."),
      line(2, "Table 1: Measurements"),
      line(2, "Table 1 continued"),
    ]),
  );

  assert.deepEqual(report.figures, [{ label: "Figure 2", page: 1 }]);
  assert.deepEqual(report.tables, [{ label: "Table 1", page: 2 }]);
  assert.equal(report.originalDataEvidence?.page, 1);
});

test("keeps article format, affiliations, and stated study site as separate facts", () => {
  const report = analyzePaper(
    makePdf([
      line(1, "Review Article", 14),
      line(1, "Department of Biology, Toronto, Canada"),
      line(1, "Correspondence: Alex Smith <alex@example.edu>"),
      line(2, "Methods", 14),
      line(2, "Participants were recruited in China for the study."),
      line(3, "Results", 14),
      line(3, "We observed a difference in the samples."),
    ]),
  );

  assert.equal(report.articleType, "Review");
  assert.deepEqual(report.affiliationCountries, ["Canada (North America)"]);
  assert.deepEqual(report.studySites, ["China (Asia)"]);
  assert.deepEqual(report.correspondingAuthors, [{ name: "Alex Smith", page: 1 }]);
});

test("does not mistake a correspondence author note for a Letter format", () => {
  const report = analyzePaper(
    makePdf([
      line(1, "Correspondence: Alex Smith <alex@example.edu>"),
      line(2, "Methods", 14),
      line(2, "Details"),
      line(3, "Results", 14),
      line(3, "We measured a result."),
    ]),
  );

  assert.equal(report.articleType, "Likely research article");
});
