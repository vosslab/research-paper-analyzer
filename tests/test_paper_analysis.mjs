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
      line(4, "Author contributions", 14),
      line(4, "All authors contributed."),
    ]),
  );

  assert.deepEqual(
    report.sections.map((section) => section.heading),
    ["Introduction", "Experimental Procedures", "Results and Discussion"],
  );
  assert.equal(report.references?.heading, "References");
  assert.equal(report.references.characters, "References 1. Example citation".length);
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

test("does not count a continued caption on a later page twice", () => {
  const report = analyzePaper(
    makePdf([
      line(1, "Results", 14),
      line(1, "Figure 1. First part of the legend."),
      line(2, "Figure 1. Continued legend text."),
    ]),
  );

  assert.deepEqual(report.figures, [{ label: "Figure 1", page: 1 }]);
});

test("keeps real first-page sections outside a Sections sidebar", () => {
  const report = analyzePaper(
    makePdf([
      { ...line(1, "Abstract", 14), x: 20 },
      { ...line(1, "Sections", 14), x: 400 },
      { ...line(1, "Introduction", 14), x: 400 },
      { ...line(1, "Methods", 14), x: 20 },
      { ...line(1, "Results", 14), x: 20 },
      { ...line(1, "References", 14), x: 20 },
    ]),
  );

  assert.deepEqual(
    report.sections.map((section) => section.heading),
    ["Abstract", "Methods", "Results"],
  );
});

test("counts standalone and run-in subsections under their parent chart heading", () => {
  const text = (value, y, fontName) => ({ ...line(1, value), y, fontName });
  const methods = [
    text("Methods", 725, "heading"),
    text("Preparing specimens", 699, "heading"),
    text("The team prepared each sample using one standardized procedure.", 680, "body"),
    text("Data collection. The team recorded all changes at fixed intervals.", 648, "heading"),
    text("Measurements were compared across experimental conditions.", 635, "body"),
    text("Control specimens were measured alongside the experimental samples.", 622, "body"),
  ];
  const report = analyzePaper(
    makePdf([
      text("Introduction", 775, "heading"),
      text("The paper describes a comparison of two experimental designs.", 757, "body"),
      ...methods,
      text("Results", 602, "heading"),
      text("The measurements differed across experimental conditions.", 585, "body"),
    ]),
  );
  assert.deepEqual(
    report.sections.map((section) => section.heading),
    ["Introduction", "Methods", "Results"],
  );
  assert.deepEqual(report.sections[1].subsections, [
    { label: "Preparing specimens", page: 1 },
    { label: "Data collection", page: 1 },
  ]);
  assert.equal(report.sections[1].characters, methods.map((item) => item.text).join(" ").length);
});

test("excludes repeated running heads and picture labels from the section chart", () => {
  const ocr = (page, value, y) => ({ ...line(page, value), y, fontName: "ocr" });
  const report = analyzePaper(
    makePdf([
      ocr(1, "Example Research Journal", 780),
      ocr(1, "INTRODUCTION", 700),
      ocr(1, "The introduction describes prior work and the question at hand.", 675),
      ocr(2, "Example Research Journal", 780),
      ocr(2, "MATERIALS AND METHODS", 740),
      ocr(2, "The authors selected a sample and followed a standard procedure.", 715),
      ocr(3, "Example Research Journal", 780),
      ocr(3, "RESULTS", 740),
      ocr(3, "Saccharomyces cerevisiae", 680),
      ocr(3, "Figure 1. Measurements across experimental conditions.", 650),
    ]),
  );
  assert.deepEqual(
    report.sections.map((section) => section.heading),
    ["INTRODUCTION", "MATERIALS AND METHODS", "RESULTS"],
  );
  assert.deepEqual(report.figures, [{ label: "Figure 1", page: 3 }]);
});

test("keeps manuscript headings beside line numbers while excluding a table cell", () => {
  const text = (page, value, x, y) => ({ ...line(page, value, 12), x, y, fontName: "text" });
  const report = analyzePaper(
    makePdf([
      text(1, "Results", 72, 710),
      text(1, "The paper reports measurements across all experimental conditions.", 72, 689),
      text(2, "Method", 72, 740),
      text(2, "Sample size", 240, 740),
      text(2, "MATERIALS AND METHODS", 72, 581),
      text(2, "380", 35, 581),
      text(2, "The authors selected a sample and followed a standard procedure.", 72, 560),
      text(2, "381", 35, 560),
      text(3, "References", 72, 610),
      text(3, "942", 35, 610),
      text(3, "1. Example citation", 72, 580),
    ]),
  );
  assert.deepEqual(
    report.sections.map((section) => [section.heading, section.page]),
    [
      ["Results", 1],
      ["MATERIALS AND METHODS", 2],
    ],
  );
  assert.equal(report.references?.page, 3);
});

test("keeps figure counts when there are no reliable section boundaries", () => {
  const report = analyzePaper(
    makePdf([
      line(1, "An example paper with unusual headings", 16),
      line(1, "Figure 1. Measurements across experimental conditions."),
    ]),
  );
  assert.deepEqual(report.sections, []);
  assert.deepEqual(report.figures, [{ label: "Figure 1", page: 1 }]);
});

test("identifies a thesis from the title page even when it has research sections", () => {
  const report = analyzePaper(
    makePdf([
      line(1, "A study of biological measurement", 20),
      line(1, "A thesis submitted in partial fulfillment of the requirements"),
      line(1, "for the degree of Doctor of Philosophy"),
      line(2, "Methods"),
      line(3, "Results"),
    ]),
  );
  assert.equal(report.articleType, "Thesis / dissertation");
  assert.equal(report.articleTypeEvidence?.page, 1);
});

test("leaves type unresolved when Methods and Results appear in a document with a paginated contents list", () => {
  const report = analyzePaper(
    makePdf([
      line(1, "An example reference guide", 20),
      line(2, "Contents", 14),
      line(2, "1 Methods . . . . . 3"),
      line(2, "2 Results . . . . . 4"),
      line(3, "Methods", 14),
      line(4, "Results", 14),
    ]),
  );
  assert.equal(report.articleType, "Undetermined");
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

test("follows a corresponding-author star and a uniquely matching email surname", () => {
  const report = analyzePaper(
    makePdf([
      line(1, "A study", 18),
      line(1, "Qiao Zhou1*", 12),
      line(1, "Anne Grapin-Botton", 12),
      line(1, "* Corresponding author", 10),
      line(1, "e-mail: botton@example.edu", 10),
      line(1, "Methods", 14),
      line(2, "Results", 14),
    ]),
  );

  assert.deepEqual(report.correspondingAuthors, [
    { name: "Qiao Zhou", page: 1 },
    { name: "Anne Grapin-Botton", page: 1 },
  ]);
});
