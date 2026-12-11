import assert from "node:assert/strict";
import test from "node:test";

import { analyzePaper } from "../src/analyze_paper.ts";

function names(lines) {
  return analyzePaper({ pageCount: 5, metadata: {}, textlessPages: [], lines })
    .correspondingAuthors;
}

function line(page, text, y, x = 36, size = 10) {
  return { page, text, x, y, size };
}

test("resolves multiple authors in a wrapped late correspondence note", () => {
  assert.deepEqual(
    names([
      line(1, "Measurements of protein folding", 705, 36, 20),
      line(1, "Eva R. Mar\u00edn, Jonas T. Berg and Ann L. Hill", 670),
      line(1, "Abstract", 630),
      line(5, "Reprints and permissions are available online.", 180, 320, 8),
      line(5, "Correspondence and requests for materials should be", 170, 320, 8),
      line(5, "addressed to E.R.M. (office@example.edu) or J.T.B.", 160, 320, 8),
    ]),
    [
      { name: "Eva R. Mar\u00edn", page: 5 },
      { name: "Jonas T. Berg", page: 5 },
    ],
  );
});

test("uses an explicit reprint recipient with a title and surname", () => {
  assert.deepEqual(
    names([
      line(1, "Rina Kumar and Leonora Wu", 670),
      line(1, "Abstract", 630),
      line(1, "Address reprint requests to Dr. Wu at the Department of Biology.", 110),
    ]),
    [{ name: "Leonora Wu", page: 1 }],
  );
});

test("links a detached note marker to the nearest preceding byline name", () => {
  assert.deepEqual(
    names([
      line(1, "Rina Kumar", 670, 36, 12),
      line(1, ", Leonora Wu", 670, 156, 12),
      line(1, "a, \u21d1", 676, 142, 8),
      line(1, "Abstract", 630),
      line(1, "\u21d1 Corresponding author at: 650 West 168th Street, New York", 110, 36, 8),
    ]),
    [{ name: "Rina Kumar", page: 1 }],
  );
});

test("uses addresses attached to the note and excludes postal names and unrelated emails", () => {
  const byline = [line(1, "Rina Kumar and Leonora Wu", 670), line(1, "Abstract", 630)];
  assert.deepEqual(
    names([
      ...byline,
      line(1, "Corresponding author. Address: Department of Biology and", 110, 36, 8),
      line(1, "Molecular Biophysics, West Lafayette, USA", 100, 36, 8),
      line(1, "E-mail address: leonora.wu@example.edu (L. Wu).", 90, 36, 8),
      line(1, "rina.kumar@example.edu", 90, 320, 8),
    ]),
    [{ name: "Leonora Wu", page: 1 }],
  );
  assert.deepEqual(
    names([
      ...byline,
      line(1, "Corresponding author at: West Lafayette, USA", 110, 36, 8),
      line(1, "rina.kumar@example.edu", 90, 320, 8),
    ]),
    [],
  );
});

test("a singular note with a unique author marker takes precedence over a nearby email", () => {
  assert.deepEqual(
    names([
      line(1, "Measurements across groups of cells", 710, 36, 20),
      line(1, "Alice Brown* and Ben Carter", 680),
      line(1, "Abstract", 650),
      line(1, "* Corresponding author.", 110),
      line(1, "E-mail: ben.carter@example.edu", 98),
    ]),
    [{ name: "Alice Brown", page: 1 }],
  );
});

test("a singular label retains both byline authors when the note names their mailing addresses", () => {
  assert.deepEqual(
    names([
      line(1, "Timothy S. Baker and Mavis Agbandje-McKenna*", 680),
      line(1, "Abstract", 650),
      line(1, "* Corresponding author. Mailing address for T. S. Baker: Department", 110),
      line(1, "of Chemistry. Mailing address for M. Agbandje-McKenna:", 98),
      line(1, "Department of Biochemistry and Molecular Biology", 86),
    ]),
    [
      { name: "Mavis Agbandje-McKenna", page: 1 },
      { name: "Timothy S. Baker", page: 1 },
    ],
  );
});
