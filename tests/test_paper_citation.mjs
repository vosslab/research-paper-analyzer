import assert from "node:assert/strict";
import test from "node:test";

import { findCitation } from "../src/paper_citation.ts";

function line(page, text, size = 10) {
  return { page, text, x: 20, y: 700, size };
}

test("uses an article opening page citation", () => {
  const citation = findCitation(
    [
      line(1, "Biophysical Journal Volume 96 January 2009 632\u2013645", 8),
      line(1, "Finding and Characterizing Tunnels in Macromolecules", 18),
      line(1, "Ryan G. Coleman and Kim A. Sharp", 10),
    ],
    {},
  );

  assert.deepEqual(citation, {
    title: "Finding and Characterizing Tunnels in Macromolecules",
    journal: "Biophysical Journal",
    year: 2009,
  });
});

test("skips a ResearchGate cover sheet and reads the article title", () => {
  const citation = findCitation(
    [
      line(
        1,
        "See discussions, stats, and author profiles for this publication at: ResearchGate",
        11,
      ),
      line(1, "Article in Current Science \u00b7 November 2017", 10),
      line(2, "Automatic Question Generation Approaches and Evaluation Techniques", 19),
      line(2, "Manisha Divate and Usha Gandhi", 11),
    ],
    { title: "ResearchGate publication" },
  );

  assert.deepEqual(citation, {
    title: "Automatic Question Generation Approaches and Evaluation Techniques",
    journal: "Current Science",
    year: 2017,
  });
});

test("accepts a printed title that mentions a repository", () => {
  const citation = findCitation(
    [
      line(1, "Comparing ResearchGate, repositories, and library search", 20),
      line(1, "Journal of Information Science Volume 47 May 2021", 10),
      line(1, "Abstract", 12),
      line(2, "A larger display heading within the article", 26),
    ],
    {},
  );
  assert.equal(citation.title, "Comparing ResearchGate, repositories, and library search");
  assert.equal(citation.year, 2021);
});

test("uses a plausible embedded title while rejecting identifier metadata", () => {
  const citation = findCitation(
    [
      line(1, "Educational Measurement: Issues and Practice", 10),
      line(1, "November 2018, Vol. 0, No. 0, pp. 1\u20136", 9),
      line(1, "A Cost\u2013Benefit Analysis of Automatic Item Generation", 19),
    ],
    { title: "A Cost\u2013Benefit Analysis of Automatic Item Generation" },
  );

  assert.equal(citation.title, "A Cost\u2013Benefit Analysis of Automatic Item Generation");
  assert.equal(citation.year, 2018);

  const identifier = findCitation([line(1, "A real paper title with three words", 18)], {
    title: "PII: 0021-9290(94)00116-L",
  });
  assert.equal(identifier.title, "A real paper title with three words");
});

test("recognizes a repeated journal masthead without accepting prose", () => {
  const citation = findCitation(
    [
      line(1, "Nucleic Acids Research", 12),
      line(1, "Volume 12, 1984", 8),
      line(2, "Nucleic Acids Research", 12),
      line(3, "Nucleic Acids Research", 12),
      line(3, "This research describes a result from the experiment.", 10),
    ],
    {},
  );

  assert.equal(citation.journal, "Nucleic Acids Research");
  assert.equal(citation.year, 1984);
});

test("gives an explicit publication date priority over body-month text", () => {
  const citation = findCitation(
    [
      line(1, "Journal of Browser Biology doi: 10.1234/example", 9),
      line(1, "This analysis began in March 2017.", 10),
      line(1, "Published online 2021", 9),
    ],
    {},
  );

  assert.equal(citation.year, 2021);
});

test("keeps a journal masthead out of the title", () => {
  const citation = findCitation(
    [
      line(1, "International Journal of Testing", 16),
      line(1, "The Role of Item Models in", 16),
      line(1, "Automatic Item Generation", 16),
      line(2, "The digital library includes a separate usage page.", 10),
      line(3, "International Journal of Testing, 12: 273\u2013298, 2012", 8),
    ],
    {},
  );

  assert.equal(citation.journal, "International Journal of Testing");
  assert.equal(citation.title, "The Role of Item Models in Automatic Item Generation");
  assert.equal(citation.year, 2012);
});

test("uses a journal line next to a dated volume header", () => {
  const citation = findCitation(
    [
      line(1, "Educational Measurement Issues and Practice", 10),
      line(1, "November 2018, Vol. 37, No. 4", 9),
    ],
    {},
  );

  assert.equal(citation.journal, "Educational Measurement Issues and Practice");
  assert.equal(citation.year, 2018);
});
