import assert from "node:assert/strict";
import test from "node:test";

import { collectTextLines } from "../src/pdf_text.ts";

function item(str, x, y, width, hasEOL = false) {
  return {
    str,
    transform: [10, 0, 0, 10, x, y],
    width,
    height: 10,
    hasEOL,
    fontName: "text",
  };
}

test("keeps a caption separate across a two-column gutter", () => {
  const lines = collectTextLines(10, 612, [
    item("structure of the knowledge and skills required to produce the", 59.76, 55.801, 242.08),
    item("Table 6. Validation Table", 373.833, 55.803, 120, true),
  ]);

  assert.deepEqual(
    lines.map((line) => line.text),
    ["structure of the knowledge and skills required to produce the", "Table 6. Validation Table"],
  );
});

test("keeps ordinary text fragments on the same line", () => {
  const lines = collectTextLines(1, 612, [
    item("Methods", 59.76, 500, 40),
    item("and procedures", 104, 500, 75, true),
  ]);

  assert.deepEqual(
    lines.map((line) => line.text),
    ["Methods and procedures"],
  );
});
