import assert from "node:assert/strict";
import test from "node:test";

import { findJournalMetric } from "../src/journal_metrics.ts";

const catalog = {
  citationSource: "OpenAlex Sources: 2yr_mean_citedness",
  snapshotDate: "2026-10-14",
  citationYear: 2025,
  journals: [
    {
      id: "S1",
      title: "Example Biology",
      issns: ["1234567X"],
      value: 4.2,
    },
    {
      id: "S2",
      title: "Shared Title",
      issns: ["00000001"],
      value: 1,
    },
    {
      id: "S3",
      title: "Shared Title",
      issns: ["00000002"],
      value: 2,
    },
  ],
};

test("findJournalMetric prefers a valid unique ISSN", () => {
  assert.deepEqual(findJournalMetric(catalog, { journal: "Other", issns: ["1234-567X"] }), {
    value: 4.2,
    year: 2025,
    snapshotDate: "2026-10-14",
    url: "https://openalex.org/S1",
  });
});

test("findJournalMetric normalizes a unique journal title", () => {
  assert.equal(findJournalMetric(catalog, { journal: "EXAMPLE: Biology", issns: [] })?.value, 4.2);
});

test("findJournalMetric leaves ambiguous matches unresolved", () => {
  assert.equal(findJournalMetric(catalog, { journal: "Shared Title", issns: [] }), undefined);
});
