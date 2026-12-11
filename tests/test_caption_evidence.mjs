import assert from "node:assert/strict";
import test from "node:test";

import { analyzePaper } from "../src/analyze_paper.ts";

function line(page, text, y, fontName = "body", x = 50) {
  return { page, text, x, y, size: 10, fontName };
}

function analyze(lines) {
  return analyzePaper({
    pageCount: Math.max(...lines.map((item) => item.page)),
    textlessPages: [],
    lines,
    metadata: {},
  });
}

test("keeps the caption page when a wrapped reference appears first", () => {
  const report = analyze([
    line(1, "The results are illustrated in", 500),
    line(1, "Fig. 1.", 488),
    line(1, "Figure 2 also illustrates the difference between groups.", 476),
    line(1, "We refer readers to Fig. 2 and Fig. 3 for background.", 464),
    line(2, "Figure 1. Measurements across groups", 400, "caption"),
    line(3, "Figure 1 (continued)", 400, "caption"),
  ]);

  assert.deepEqual(report.figures, [{ label: "Figure 1", page: 2 }]);
});

test("a sentence-opening callout cannot displace a punctuated caption", () => {
  const report = analyze([
    line(1, "Figure 2 therefore illustrates the difference", 650),
    line(1, "between the groups of measurements in this paper.", 638),
    line(1, "Figure 3 similarly describes the layout.", 530),
    line(2, "Figure 2. Measurements by group", 650),
  ]);

  assert.deepEqual(report.figures, [{ label: "Figure 2", page: 2 }]);
});

test("preserves dotted identifiers, numbers starting a description, and OCR-spaced labels", () => {
  const report = analyze([
    line(1, "Figure 1. 3-D arrangement", 440),
    line(1, "Figure 2 . 50 cm from the sampling point", 390),
    line(2, "F i g . 4 . 1 Schematic of the setup", 410),
    line(2, "Figure 4.2A: Detail of the setup", 370),
    line(2, "Figure 4.2B: Second view of the setup", 310),
    line(3, "T able 4.1 — Summary of the measurements", 500),
    line(3, "Table", 400),
    line(3, "4.2: Replicate measurements", 389),
  ]);

  assert.deepEqual(report.figures, [
    { label: "Figure 1", page: 1 },
    { label: "Figure 2", page: 1 },
    { label: "Figure 4.1", page: 2 },
    { label: "Figure 4.2", page: 2 },
  ]);
  assert.deepEqual(report.tables, [
    { label: "Table 4.1", page: 3 },
    { label: "Table 4.2", page: 3 },
  ]);
});

test("corroborates OCR-split numbers and reordered labels with independent evidence", () => {
  const report = analyze([
    line(1, "Fig. 10. Sample positions", 480),
    line(1, "Fig. 1 I. Individual measurements", 365),
    line(2, "Distances by group Figure 12", 410, "caption"),
    line(2, "Distances by group. The plotted values are averages.", 398, "caption"),
    line(2, "An unrelated body line mentions Figure 13", 370),
    line(2, "An unrelated body line mentions Figure 13 again.", 358),
    line(3, "Figure 14. Comparison against controls", 450),
    line(4, "We compare Figures 11 and 12 in the discussion.", 500),
  ]);

  assert.deepEqual(report.figures, [
    { label: "Figure 10", page: 1 },
    { label: "Figure 11", page: 1 },
    { label: "Figure 12", page: 2 },
    { label: "Figure 14", page: 3 },
  ]);
});

test("skips front-matter lists and keeps the corresponding body captions", () => {
  const report = analyze([
    line(1, "List of Tables", 740, "heading"),
    line(1, "T ABLE 1. C OUNTS BY GROUP.", 700),
    line(1, ".......................... 3", 688, "body", 100),
    line(1, "TABLE 2. Additional counts .............. 4", 660),
    line(2, "TABLE 1", 550, "caption"),
    line(2, "Counts by group", 538, "caption"),
  ]);

  assert.deepEqual(report.tables, [{ label: "Table 1", page: 2 }]);
});
