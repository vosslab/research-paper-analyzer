import assert from "node:assert/strict";
import test from "node:test";

import { findSections, isMethodsHeading } from "../src/paper_sections.ts";

function line(page, text, y, fontName = "body", x = 72) {
  return { page, text, x, y, size: 10, fontName };
}

test("keeps wrapped availability notices and linked caption lists out of supplements", () => {
  const result = findSections([
    line(1, "Discussion", 730, "bold"),
    line(1, "The results show a pronounced difference.", 706),
    line(1, "Supplementary Data", 680, "bold"),
    line(1, "Supplementary data associated with this article", 662),
    line(1, "can be found, in the online version, at doi:10.1000/", 651),
    line(1, "example", 640),
    line(1, "Supporting Information", 610, "bold"),
    line(1, "Figure S1. Additional measurements recorded for the analysis.", 595, "bold"),
    line(1, "(PDF)", 584),
    line(1, "References", 560, "bold"),
    line(1, "1. Adams A. An earlier report.", 547),
  ]);
  assert.deepEqual(result.auxiliarySections, []);
  assert.equal(result.supplementaryLineIndexes.size, 0);
  assert.equal(result.references?.page, 1);
});

for (const notice of [
  ["Eight figures are available at http:", "//example.org/supplement/figures."],
  ["Supplementary materials are provided as a separate PDF."],
]) {
  test(`omits the supplement availability notice "${notice[0]}"`, () => {
    const result = findSections([
      line(1, "Discussion", 720, "bold"),
      line(1, "The experiments produced similar results.", 700),
      line(1, "Supplementary Material", 640, "bold"),
      ...notice.map((text, index) => line(1, text, 625 - index * 12)),
      line(2, "Acknowledgments", 720, "bold"),
      line(2, "We thank our colleagues for their reviews.", 700),
      line(2, "References", 660, "bold"),
      line(2, "1. Adams A. An earlier report.", 645),
    ]);
    assert.deepEqual(result.auxiliarySections, []);
    assert.equal(result.supplementaryLineIndexes.size, 0);
  });
}

test("recognizes a figure download notice on the page after its description", () => {
  const result = findSections([
    line(1, "Discussion", 720, "bold"),
    line(1, "The experiments produced similar results.", 700),
    line(1, "Supporting Information", 115, "bold"),
    line(1, "Figure S1. The distribution of the measured values.", 100, "bold"),
    line(1, "The histogram shows the distance between adjacent measurements.", 86),
    line(2, "Found at DOI: 10.1000/journal.123.sg001 (1.8 MB TIF).", 720),
    line(2, "Figure S2. The profile of the largest sample.", 705, "bold"),
    line(2, "Found at DOI: 10.1000/journal.123.sg002 (2 MB TIF).", 691),
    line(2, "References", 660, "bold"),
    line(2, "1. Adams A. An earlier report.", 645),
  ]);
  assert.deepEqual(result.auxiliarySections, []);
  assert.equal(result.supplementaryLineIndexes.size, 0);
  assert.equal(result.references?.page, 2);
});

test("recognizes printed Supporting Text with a split word after References", () => {
  const result = findSections([
    line(1, "Discussion", 720, "bold"),
    line(1, "Supporting Text, which is published on the journal web site, has details.", 700),
    line(1, "References", 660, "bold"),
    line(1, "1. Adams A. An earlier report.", 645),
    line(2, "Supp orting Text", 720, "bold"),
    line(2, "Constrained Cross-Correlation Function. The derivation starts with:", 690, "bold"),
    line(2, "C(x) = f(x) + g(x)", 668),
    line(3, "The denominator uses the same coordinates.", 720),
  ]);
  assert.deepEqual(
    result.auxiliarySections.map(({ heading, page, endPage }) => [heading, page, endPage]),
    [["Supporting Text", 2, 3]],
  );
  assert.deepEqual([...result.supplementaryLineIndexes], [4, 5, 6, 7]);
  assert.equal(result.references?.endPage, 1);
});

test("recognizes a supplement PDF with a printed cover and keeps its methods out of the chart", () => {
  const result = findSections([
    line(1, "Supporting Online Material for", 710, "bold"),
    line(1, "A study of particle motion", 675, "title"),
    line(1, "This PDF file includes:", 635),
    line(1, "Materials and Methods", 610, "bold"),
    line(1, "Figure S1", 593),
    line(2, "Materials and Methods", 730, "bold"),
    line(2, "Particle tracks were collected under bright light.", 700),
    line(3, "Figure S1. Particle trajectories at dusk.", 550),
  ]);
  assert.deepEqual(result.sections, []);
  assert.deepEqual(
    result.auxiliarySections.map(({ heading, page, endPage }) => [heading, page, endPage]),
    [["Supporting Online Material for", 1, 3]],
  );
  assert.ok(result.supplementaryLineIndexes.has(7));
});

test("preserves a supplement cover when its DOI masthead follows the heading in text order", () => {
  const result = findSections([
    line(1, "SUPPORT ING INFOR MATION", 715, "bold", 290),
    line(1, "doi: 10.1000/journal.123", 742),
    line(1, "www.example.org/journal", 40),
    line(2, "Figure S1. Measurements at high magnification.", 520),
    line(3, "Figure S2. Measurements at low magnification.", 520),
  ]);
  assert.equal(result.auxiliarySections[0]?.heading, "SUPPORTING INFORMATION");
  assert.equal(result.auxiliarySections[0]?.page, 1);
  assert.equal(result.auxiliarySections[0]?.endPage, 3);
});

test("assigns a caption to its supplemental banner when PDF line order is reversed", () => {
  const result = findSections([
    line(1, "Results", 700, "bold"),
    line(1, "The main findings are described here.", 680),
    line(2, "References", 700, "bold"),
    line(2, "1. Adams A. An earlier report.", 680),
    line(3, "Supplementary Material 1. Sequence alignments.", 634, "bold"),
    line(3, "The alignments summarize the full dataset.", 617),
    line(3, "Supplementary Material for Online Only", 740, "bold"),
    line(7, "Supplementary Material 2. Additional validation data.", 610, "bold"),
  ]);
  assert.equal(result.references?.endPage, 2);
  assert.equal(result.auxiliarySections[0]?.endPage, 7);
  assert.ok(result.supplementaryLineIndexes.has(4));
});

test("uses recurring caption pages to locate appended Extended Data", () => {
  const result = findSections([
    line(1, "Results", 728, "bold"),
    line(1, "Figure 1. Measurements of the primary outcome.", 600),
    line(2, "Methods", 720, "bold"),
    line(2, "The technician recorded the signal under constant illumination.", 690),
    line(3, "Extended Data Figure 1 | A repeat under different conditions.", 580, "bold"),
    line(3, "Repetition confirmed the original observations.", 565),
    line(4, "Extended Data Figure 2 | Comparing the two runs.", 580, "bold"),
    line(4, "The replicate data were plotted separately.", 565),
  ]);
  assert.deepEqual(
    result.auxiliarySections.map(({ heading, page, endPage }) => [heading, page, endPage]),
    [["Extended Data", 3, 4]],
  );
  assert.deepEqual([...result.supplementaryLineIndexes], [4, 5, 6, 7]);
  assert.equal(result.sections[1]?.endPage, 2);
});

test("uses layout to reject Methods in prose and accept a numbered method heading", () => {
  const result = findSections([
    line(1, "Introduction", 730, "bold"),
    line(1, "Previous work described alternative measurement", 701),
    line(1, "methods. We use another technique in this paper.", 689),
    line(1, "2. Method", 602, "bold"),
    line(1, "98", 602, "body", 580),
    line(1, "99", 592, "body", 580),
    line(1, "2.1. Data collection", 580, "bold"),
    line(1, "The readings were taken at regular intervals.", 560),
  ]);
  assert.deepEqual(
    result.sections.filter((item) => isMethodsHeading(item.heading)).map(({ heading }) => heading),
    ["Method"],
  );
});

test("accepts a run-in Materials and Methods heading distinguished from surrounding prose", () => {
  const result = findSections([
    line(1, "Discussion", 716, "bold"),
    line(1, "The results had two implications.", 685),
    line(1, "Materials and Methods. Samples were obtained from the collection.", 660, "bold"),
    line(1, "They were assayed in random order.", 646),
    line(1, "References", 608, "bold"),
    line(1, "1. Adams A. An earlier report.", 590),
  ]);
  assert.deepEqual(
    result.sections.map(({ heading }) => heading),
    ["Discussion", "Materials and Methods"],
  );
});

test("removes first-page structured abstract methods before the Introduction", () => {
  const result = findSections([
    line(1, "Abstract", 730, "bold"),
    line(1, "Methods", 700, "abstract-heading"),
    line(1, "Two trials were performed.", 680),
    line(1, "Results", 650, "abstract-heading"),
    line(1, "The trials had similar results.", 630),
    line(1, "Introduction", 540, "bold"),
    line(1, "This field has long focused on capture efficiency.", 520),
    line(2, "Experimental", 730, "bold"),
    line(2, "The device was calibrated before installation.", 707),
  ]);
  assert.deepEqual(
    result.sections.map(({ heading, page }) => [heading, page]),
    [
      ["Abstract", 1],
      ["Introduction", 1],
      ["Experimental", 2],
    ],
  );
});
