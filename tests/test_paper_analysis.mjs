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

test("joins a split caption label and does not count figure panels separately", () => {
  const report = analyzePaper(
    makePdf([
      line(1, "Table"),
      line(1, "1"),
      line(1, "Figure 2. Caption for the whole figure."),
      line(1, "Fig. 2A Detailed view in panel A."),
      line(1, "Fig. 2B Detailed view in panel B."),
    ]),
  );

  assert.deepEqual(report.tables, [{ label: "Table 1", page: 1 }]);
  assert.deepEqual(report.figures, [{ label: "Figure 2", page: 1 }]);
});

test("counts standalone and Roman-numeral table captions without counting table callouts", () => {
  const report = analyzePaper(
    makePdf([
      line(1, "Table 1"),
      line(2, "TableII. Statistics of combined values"),
      line(2, "Table 3, column 1, gives the raw values."),
      line(2, "Table IV shows the counts from the experiment."),
      line(2, "Figure 2 shows the measured response."),
      line(3, "Table S1. Supplementary measurements"),
    ]),
  );

  assert.deepEqual(report.tables, [
    { label: "Table 1", page: 1 },
    { label: "Table II", page: 2 },
  ]);
});

test("does not include captions after an appended supplement heading", () => {
  const report = analyzePaper(
    makePdf([
      line(1, "Results", 14),
      line(1, "Figure 1. Main article result."),
      line(2, "Supplementary Materials", 14),
      line(2, "Figure 1. Supplementary result."),
      line(2, "Table 1: Supplementary measurements"),
    ]),
  );

  assert.deepEqual(report.figures, [{ label: "Figure 1", page: 1 }]);
  assert.deepEqual(report.tables, []);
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

test("recognizes explicit original-research publisher labels", () => {
  for (const label of ["Original Research Article", "TYPE Brief Research Report"]) {
    const report = analyzePaper(makePdf([line(1, label, 14)]));
    assert.equal(report.articleType, "Research article");
  }
});

test("uses the whole outline to leave book chapters out of an article chart", () => {
  const report = analyzePaper(
    makePdf([
      line(1, "Collected Studies of Biological Measurement", 20),
      line(2, "ISBN: 978-1-2345-6789-7"),
      line(3, "Contents", 16),
      line(3, "Chapter One", 14),
      line(3, "Chapter Two", 14),
      line(4, "Introduction", 16),
      line(4, "Methods", 16),
      line(4, "Results", 16),
      line(4, "Figure 1. Measurements from the first experiment."),
    ]),
  );

  assert.equal(report.articleType, "Book");
  assert.equal(report.articleTypeEvidence?.page, 3);
  assert.deepEqual(report.sections, []);
  assert.deepEqual(report.figures, [{ label: "Figure 1", page: 4 }]);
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
  assert.deepEqual(report.affiliationLocation, {
    label: "Canada",
    source: "affiliation-country",
  });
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
      line(1, "* Corresponding authors", 10),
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

test("uses a country printed in the named corresponding-author address", () => {
  const report = analyzePaper(
    makePdf([
      line(1, "Correspondence: Ada Lovelace, Department of Biology, Toronto, Canada"),
      line(1, "Department of Biology, Toronto, Canada"),
    ]),
  );

  assert.deepEqual(report.affiliationLocation, {
    label: "Canada",
    source: "corresponding-author",
  });
});

test("follows wrapped correspondence notes with accented and hyphenated names", () => {
  const report = analyzePaper(
    makePdf([
      line(1, "Correspondence to Gotthold Fläschner (g@example.edu), Jonas Ries"),
      line(1, "23"),
      line(1, "(j@example.edu), Ion Andreu (i@example.edu) or Pere Roca - Cusachs"),
      line(1, "24"),
      line(1, "(p@example.edu)."),
    ]),
  );

  assert.deepEqual(report.correspondingAuthors, [
    { name: "Gotthold Fläschner", page: 1 },
    { name: "Jonas Ries", page: 1 },
    { name: "Ion Andreu", page: 1 },
    { name: "Pere Roca-Cusachs", page: 1 },
  ]);
});

test("finds a named author beside a corresponding-author email note", () => {
  const report = analyzePaper(
    makePdf([
      line(1, "Max L. Nibert", 12),
      line(1, "* Corresponding author. E-mail: mnibert@example.edu", 10),
    ]),
  );

  assert.deepEqual(report.correspondingAuthors, [{ name: "Max L. Nibert", page: 1 }]);
});

test("resolves correspondence initials to an unambiguous byline name", () => {
  const report = analyzePaper(
    makePdf([
      line(1, "Michael Yeager", 12),
      line(1, "Correspondence and requests for materials should be addressed to M.Y."),
      line(1, "yeager@example.edu"),
    ]),
  );

  assert.deepEqual(report.correspondingAuthors, [{ name: "Michael Yeager", page: 1 }]);
});

test("resolves abbreviated correspondence names after an email address", () => {
  const report = analyzePaper(
    makePdf([
      line(1, "Satya P. Mallick", 12),
      line(1, "Corresponding author. Department of Biology"),
      line(1, "E-mail address: spmallick@example.edu"),
      line(1, "(S.P. Mallick)."),
    ]),
  );

  assert.deepEqual(report.correspondingAuthors, [{ name: "Satya P. Mallick", page: 1 }]);
});

test("does not assign a corresponding author from an ordinary email", () => {
  const report = analyzePaper(makePdf([line(1, "Alex Smith alex@example.edu", 12)]));

  assert.deepEqual(report.correspondingAuthors, []);
});

test("uses the modal country from distinct wrapped affiliation entries", () => {
  const report = analyzePaper(
    makePdf([
      line(1, "1. Institute of Biology, Barcelona,"),
      line(1, "1"),
      line(1, "Spain."),
      line(1, "2. University of Biology, Madrid, Spain."),
      line(1, "3. University of Biology, Berlin, Germany."),
    ]),
  );

  assert.deepEqual(report.affiliationLocation, {
    label: "Spain",
    source: "affiliation-country",
  });
});

test("uses a modal region when country votes tie across Europe and Asia", () => {
  const report = analyzePaper(
    makePdf([
      line(1, "Department of Biology, Vienna, Austria"),
      line(1, "Department of Biology, Berlin, Germany"),
      line(1, "Department of Biology, Jerusalem, Israel"),
      line(1, "Department of Biology, Madrid, Spain"),
      line(1, "Department of Biology, Solna, Sweden"),
    ]),
  );

  assert.deepEqual(report.affiliationLocation, {
    label: "Europe",
    source: "affiliation-region",
  });
});

test("omits a location when affiliation countries and regions remain tied", () => {
  const report = analyzePaper(
    makePdf([
      line(1, "Department of Biology, Vienna, Austria"),
      line(1, "Department of Biology, Jerusalem, Israel"),
    ]),
  );

  assert.equal(report.affiliationLocation, undefined);
});

test("recognizes vertical-bar figure and table caption delimiters", () => {
  const report = analyzePaper(
    makePdf([
      line(1, "Fig. 3| Measurements across conditions"),
      line(1, "Table 4| Measurements by group"),
    ]),
  );

  assert.deepEqual(report.figures, [{ label: "Figure 3", page: 1 }]);
  assert.deepEqual(report.tables, [{ label: "Table 4", page: 1 }]);
});

test("reads publisher types despite spacing, page numbers, or access badges", () => {
  for (const [text, type] of [
    ["RESEARCH ARTICLES", "Research article"],
    ["Research Article 1355", "Research article"],
    ["R E S E A R C H  P A P E R S", "Research article"],
    ["LETTERS TO NATURE", "Letter / correspondence"],
    ["Systematic review and meta-analysis", "Review"],
    ["Technical Note Open Access", "Technical note"],
    ["Rapid Communications", "Rapid communication"],
    ["EDITORIAL", "Editorial"],
  ]) {
    const report = analyzePaper(makePdf([line(1, text), line(2, "Methods"), line(3, "Results")]));
    assert.equal(report.articleType, type);
    assert.equal(report.articleTypeEvidence.label, text.replace(/\s+/g, " "));
  }
});

test("keeps article labels separate from body headings and title fragments", () => {
  const report = analyzePaper(
    makePdf([
      line(1, "Research articles in biology", 18),
      line(1, "Abstract", 14),
      line(2, "Correspondence"),
      line(2, "Review"),
    ]),
  );
  assert.equal(report.articleType, "Undetermined");
});

test("selects a question from a main caption and preserves its printed location", () => {
  for (const [text, kind] of [
    ["Error bars indicate standard deviations.", "Variation"],
    ["Measurements from 40 participants.", "Sample size"],
    ["Response by group (n = 10).", "Sample size"],
    ["Comparison of measurements across sites.", "Comparison"],
  ]) {
    const report = analyzePaper(
      makePdf([line(1, "Figure 1. Overview of the study."), line(2, "Table 1. " + text)]),
    );
    assert.deepEqual(report.readingClue, { label: "Table 1", page: 2, kind });
  }
});

test("ignores clues in prose and supplemental captions", () => {
  const report = analyzePaper(
    makePdf([
      line(1, "Figure 1. Experimental setup."),
      line(1, "We recruited 20 participants."),
      line(2, "Supplementary Figure S1. Error bars indicate standard deviations."),
    ]),
  );
  assert.equal(report.readingClue, undefined);
});

test("recognizes an imprint without suppressing sections or treating a cited ISBN as a book", () => {
  const isbn = line(3, "ISBN 978-1-2345-6789-7");
  const book = analyzePaper(
    makePdf([line(1, "A guide to cells"), line(3, "Copyright 2020"), isbn]),
  );
  assert.equal(book.articleType, "Book");
  assert.equal(book.articleTypeEvidence.page, 3);
  const paper = analyzePaper(makePdf([line(1, "Research article"), line(3, "References"), isbn]));
  assert.equal(paper.articleType, "Research article");
});

test("accepts a delayed explicit masthead and distinguishes a supplement cover", () => {
  const paper = analyzePaper(makePdf([line(1, "Abstract"), line(1, "RESEARCH ARTICLE")]));
  assert.equal(paper.articleType, "Research article");
  const supplement = analyzePaper(makePdf([line(1, "Supplemental Data"), line(2, "Results")]));
  assert.equal(supplement.articleType, "Supplement");
  assert.equal(supplement.articleTypeEvidence.label, "Supplemental Data");
});

test("separates the uploaded version from the article type and cited preprints", () => {
  const notice = "bioRxiv preprint doi: 10.1101/example";
  const report = analyzePaper(makePdf([line(1, notice), line(1, "Review Article")]));
  assert.equal(report.preprintEvidence.label, notice);
  assert.equal(report.articleType, "Review");
  const published = analyzePaper(
    makePdf([line(1, "We cited a bioRxiv preprint"), line(4, notice)]),
  );
  assert.equal(published.preprintEvidence, undefined);
});

test("a publisher chapter notice takes precedence over the parent book's imprint", () => {
  const report = analyzePaper(
    makePdf([
      line(1, "This chapter was originally published in the book Example"),
      line(1, "ISBN 978-1-2345-6789-7"),
      line(2, "Contents"),
    ]),
  );
  assert.equal(report.articleType, "Book chapter");
  assert.equal(report.articleTypeEvidence.page, 1);
});
