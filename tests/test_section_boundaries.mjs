import assert from "node:assert/strict";
import test from "node:test";

import { findSections } from "../src/paper_sections.ts";

function line(page, text, y = 700) {
  return { page, text, x: 72, y, size: 12, fontName: "body" };
}

test("keeps caption and supplement blocks outside chart sections", () => {
  const methods = [
    line(1, "Methods", 720),
    line(1, "The samples were prepared with a standard procedure.", 690),
  ];
  const figureLegends = [
    line(2, "FIGURE LEGENDS", 720),
    line(2, "Figure 1. Measurements from the primary experiment.", 690),
    line(3, "Figure 2. A second measurement and its controls.", 690),
  ];
  const references = [line(4, "References", 720), line(4, "1. Example citation.", 690)];
  const supplement = [
    line(5, "Supplementary Materials", 720),
    line(5, "Additional methods and source data.", 690),
  ];
  const authorContributions = [
    line(6, "Author contributions", 720),
    line(6, "All authors contributed to this work.", 690),
  ];

  const result = findSections([
    ...methods,
    ...figureLegends,
    ...references,
    ...supplement,
    ...authorContributions,
  ]);

  assert.deepEqual(
    result.sections.map((section) => section.heading),
    ["Methods"],
  );
  assert.equal(result.sections[0].endPage, 1);
  assert.equal(result.sections[0].characters, methods.map((item) => item.text).join(" ").length);
  assert.deepEqual(
    result.auxiliarySections.map((section) => [section.heading, section.page, section.endPage]),
    [
      ["FIGURE LEGENDS", 2, 3],
      ["Supplementary Materials", 5, 5],
    ],
  );
  assert.equal(result.references?.endPage, 4);
});

test("does not turn an inline figure caption into a section boundary", () => {
  const figureSentence = "Figure 1. The sample measurements are shown here.";
  const result = findSections([
    line(1, "Methods", 720),
    line(1, "The authors collected measurements each day.", 690),
    line(1, figureSentence, 660),
    line(2, "Results", 720),
    line(2, "The measurements differed between groups.", 690),
    line(3, "References", 720),
  ]);

  assert.deepEqual(
    result.sections.map((section) => section.heading),
    ["Methods", "Results"],
  );
  assert.equal(result.sections[0].endPage, 1);
  assert.equal(
    result.sections[0].characters,
    `Methods The authors collected measurements each day. ${figureSentence}`.length,
  );
  assert.deepEqual(result.auxiliarySections, []);
});

test("keeps headings inside a supplement out of the chart", () => {
  const result = findSections([
    line(1, "Methods", 720),
    line(1, "The main article methods are described here.", 690),
    line(2, "Supplementary Information", 720),
    line(2, "Methods", 690),
    line(2, "The supplement has its own procedure.", 660),
    line(3, "References", 720),
  ]);

  assert.deepEqual(
    result.sections.map((section) => section.heading),
    ["Methods"],
  );
  assert.deepEqual(
    result.auxiliarySections.map((section) => section.heading),
    ["Supplementary Information"],
  );
});

test("does not cut body sections at prose mentions or a supplement download notice", () => {
  const introduction = [
    line(1, "Introduction", 720),
    line(1, "For details about the preliminary instrument calibration, see", 690),
    line(1, "Supplemental Information.", 678),
    line(1, "Appendix. It also explains the calibration uncertainty.", 666),
  ];
  const result = findSections([
    ...introduction,
    line(1, "SUPPLEMENTAL INFORMATION", 570),
    line(1, "Supplemental Information includes two figures and is available online.", 540),
    line(2, "Methods", 720),
    line(2, "The main article methods are described here.", 690),
    line(3, "Results", 720),
    line(3, "The measurements differed between groups.", 690),
    line(4, "References", 720),
  ]);

  assert.deepEqual(
    result.sections.map((section) => section.heading),
    ["Introduction", "Methods", "Results"],
  );
  assert.deepEqual(result.auxiliarySections, []);
});

test("uses repeated heading order to keep structured abstract text under Abstract", () => {
  const abstract = [
    line(2, "Abstract", 750),
    line(2, "Background", 720),
    line(2, "The study compares two ways to measure a signal.", 695),
    line(2, "Methods", 660),
    line(2, "The authors followed a predefined measurement protocol.", 640),
    line(2, "Results", 615),
    line(2, "The methods yielded comparable measurements.", 595),
  ];
  const result = findSections([
    ...abstract,
    line(3, "Background", 740),
    line(3, "This study expands on a previous comparison.", 690),
    line(4, "Methods", 720),
    line(4, "The protocol was applied to all samples in the study.", 690),
    line(5, "Results", 720),
    line(5, "The body of the paper describes the estimates.", 690),
  ]);

  assert.deepEqual(
    result.sections.map((section) => [section.heading, section.page]),
    [
      ["Abstract", 2],
      ["Background", 3],
      ["Methods", 4],
      ["Results", 5],
    ],
  );
  assert.equal(result.sections[0].characters, abstract.map(({ text }) => text).join(" ").length);
});

test("separates a supplement that follows references without a chart section", () => {
  const result = findSections([
    line(1, "References", 720),
    line(1, "1. Example citation.", 690),
    line(2, "Supplementary Data", 720),
    line(2, "Source measurements are supplied separately.", 690),
  ]);

  assert.deepEqual(result.sections, []);
  assert.equal(result.references?.endPage, 1);
  assert.deepEqual(
    result.auxiliarySections.map((section) => section.heading),
    ["Supplementary Data"],
  );
});

test("recognizes procedural headings without treating a Method sentence as methods", () => {
  const procedural = findSections([
    line(1, "Introduction", 720),
    line(1, "Context for the study.", 690),
    line(2, "Experimental restoration procedures", 720),
    line(2, "The restoration process is described here.", 690),
    line(3, "Procedures and Results", 720),
    line(3, "The measured results follow.", 690),
  ]);
  const generic = findSections([line(1, "Method. A theoretical approach.", 720)]);

  assert.deepEqual(
    procedural.sections.map((section) => section.heading),
    ["Introduction", "Experimental restoration procedures", "Procedures and Results"],
  );
  assert.deepEqual(generic.sections, []);
});

test("keeps a standalone Method heading when its layout separates it from body text", () => {
  const result = findSections([
    { ...line(1, "Method", 720), fontName: "heading", size: 14 },
    { ...line(1, "The method is explained here.", 690), fontName: "body" },
  ]);

  assert.deepEqual(
    result.sections.map((section) => section.heading),
    ["Method"],
  );
});

test("marks an appended online-only supplement as outside the chart", () => {
  const result = findSections([
    line(1, "Results", 720),
    line(1, "The main findings are described here.", 690),
    line(2, "Supplementary Material for Online Only", 720),
    line(2, "Supplementary sequence alignments.", 690),
  ]);

  assert.deepEqual(
    result.sections.map((section) => section.heading),
    ["Results"],
  );
  assert.deepEqual(
    result.auxiliarySections.map((section) => section.heading),
    ["Supplementary Material for Online Only"],
  );
});

test("infers a final numbered bibliography when it has no printed heading", () => {
  const results = [line(1, "Results", 720), line(1, "The findings are described here.", 690)];
  const bibliography = [
    line(2, "1. Adams A. A reference entry.", 720),
    line(2, "2. Brown B. A second reference entry.", 690),
    line(3, "3. Clark C. A third reference entry.", 720),
  ];
  const result = findSections([...results, ...bibliography]);

  assert.deepEqual(
    result.sections.map((section) => section.heading),
    ["Results"],
  );
  assert.equal(result.sections[0].characters, results.map((entry) => entry.text).join(" ").length);
  assert.equal(result.references?.heading, "References (inferred)");
  assert.equal(result.references?.page, 2);
  assert.equal(result.references?.endPage, 3);
});

test("finds a numbered bibliography before a later printed methods heading", () => {
  const result = findSections([
    line(1, "Results", 720),
    line(1, "The findings are described here.", 690),
    line(2, "1. Adams A. A reference entry from 2020.", 720),
    line(2, "2. Brown B. A second reference entry from 2021.", 690),
    line(2, "3. Clark C. A third reference entry from 2022.", 660),
    line(3, "Methods", 720),
    line(3, "An appendix-style protocol follows the bibliography.", 690),
  ]);

  assert.equal(result.references?.heading, "References (inferred)");
  assert.equal(result.references?.page, 2);
  assert.deepEqual(
    result.sections.map((section) => section.heading),
    ["Results", "Methods"],
  );
});

test("does not infer references from a later bibliography continuation", () => {
  const result = findSections([
    line(1, "Results", 720),
    line(1, "The findings are described here.", 690),
    line(2, "31. Adams A. A later reference entry from 2020.", 720),
    line(2, "32. Brown B. A second later reference entry from 2021.", 690),
    line(3, "33. Clark C. A third later reference entry from 2022.", 720),
  ]);

  assert.equal(result.references, undefined);
  assert.equal(result.sections[0]?.endPage, 3);
});

test("does not infer references from numbered procedural steps", () => {
  const result = findSections([
    line(1, "Methods", 720),
    line(1, "The assay followed these steps.", 690),
    line(2, "1. Collect samples from each container.", 720),
    line(2, "2. Measure the concentration after mixing.", 690),
    line(3, "3. Record the result in the worksheet.", 720),
  ]);

  assert.equal(result.references, undefined);
  assert.equal(result.sections[0]?.endPage, 3);
});

test("does not infer the bibliography inside an appended supplement", () => {
  const result = findSections([
    line(1, "Results", 720),
    line(1, "The primary findings are described here.", 690),
    line(2, "Supplementary Materials", 720),
    line(2, "1. Adams A. Supplement reference (2001).", 690),
    line(2, "2. Brown B. Supplement reference (2002).", 660),
    line(3, "3. Clark C. Supplement reference (2003).", 720),
  ]);

  assert.equal(result.references, undefined);
  assert.deepEqual(
    result.auxiliarySections.map((section) => section.heading),
    ["Supplementary Materials"],
  );
});

test("infers split-off numbered bibliography entries", () => {
  const result = findSections([
    line(1, "Results", 720),
    line(1, "The findings are described here.", 690),
    line(2, "1", 720),
    line(2, "Adams, A. A. Journal example (2001).", 690),
    line(2, "2", 660),
    line(2, "Brown, B. B. Journal example (2002).", 630),
    line(3, "3", 720),
    line(3, "Clark, C. C. Journal example (2003).", 690),
  ]);

  assert.equal(result.references?.heading, "References (inferred)");
  assert.equal(result.references?.page, 2);
});
