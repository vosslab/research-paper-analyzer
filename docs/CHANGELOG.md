## 2026-12-11

### Additions and New Features

- Added the browser-only Paper snapshot application for BIOL 301 paper selection.
- Added local PDF text extraction, a concise paper-statistics summary, and an optional closed
  details disclosure with section, caption, author, and citation evidence.
- Added a committed OpenAlex journal catalog, a refresh command, and dated two-year mean
  citedness when a journal match is available.
- Added focused analysis and browser fixtures, including a text-readable synthetic PDF.

### Behavior or Interface Changes

- The first view is a scan-friendly summary: citation, four values, section-size bars, author and
  location lines, and the W2 reading prompt. Details remain closed until a student opens them.
- PDF bytes and extracted text stay in the browser. PubMed is an optional external link that a
  student opens from a detected public DOI or PMID.
- Section and total character values are extracted-text estimates. Figure and table values are
  main-article caption estimates; image-only or poorly extractable pages are reported as partial.
- The shipped OpenAlex catalog has a 2026-10-14 source snapshot and displays the 2025
  `2yr_mean_citedness` metric. It is context, not a prestige tier or paper recommendation.

### Fixes and Maintenance

- Count subsection text toward its parent in the chart. Show detected subsection headings and
  pages under their parent in the details. Screen section candidates for running headers, table
  cells, and body text.
- Read the citation from the article's opening pages and use publication evidence for the year.
  Recognize a repository cover sheet and screen embedded titles for production identifiers.
- Recognize explicit thesis wording and additional publisher article-type labels. Figure and
  table counts still appear when section boundaries are uncertain.
- Read up to three opening PDF pages for citation evidence. Keep printing and
  repository notices out of title candidates while allowing article titles that mention those
  services. A contents list alone leaves article type undetermined.
- Add the verified Pages link, local quick start, and captured summary and detail views to the
  README and usage guide.
- Keep section headings next to manuscript line numbers. A numeric gutter label to the left of a
  heading no longer makes the heading look like a table cell.

### Decisions and Failures

- Kept OCR and extended PDF interpretation out of scope. The public first release supports
  born-digital, selectable-text PDFs and asks students to use another accessible copy when text
  cannot be extracted.
- Kept `deploy-pages.yml` as a root workflow template; no public Pages deployment is enabled by
  this change.
- The initial published-review comparison produced 19 chart rows and a 1001 px chart because
  prose and nested headings were mistaken for top-level sections. The first on-screen comparison
  also led to a more compact summary header. The focused correction resolved that chart-height
  failure without a larger redesign.
- The comparison fixtures are the official Huang bioRxiv 2022 preprint and the Beydag-Tasoz
  published 2023 review. The app presents the selected PDF's own citation rather than treating a
  preprint as its later journal version.

### Developer Tests and Notes

- Final `./build_github_pages.sh` passed. A clean scratch `npm ci` passed, and the generated
  `dist/` artifact was verified; public Pages publication remains outside this change.
- Final `./check_codebase.sh` passed its 10 Node tests. It reports five pre-existing no-console
  warnings in `tools/html_to_pdf.mjs`.
- Final Playwright smoke checks passed in Chromium, Firefox, and WebKit, including the delayed
  OpenAlex catalog state. `source source_me.sh && python3 -m pytest tests/ -q` passed 974 tests.
- Reran the revised analyzer on 146 local PDFs. Of 144 summaries, 17 had no section chart,
  down from 34. Charts over 50 rows dropped from six to zero. Figure and table results matched
  the previous run across all 144 summaries.
- Verified the opening-page citations for Coleman, Artemia, Divate, and Kosh against the PDFs.
  In a source-checked set of 12 documents, 10 matched the expected type and two remained
  undetermined. The final build passed 22 Node tests and the smoke test in all three browsers.
- Selected and transcribed a separate five-PDF holdout before running either build. Both builds
  recovered four complete titles, four years, and two clean venues. The sample exposed extra
  chart rows, a truncated title, and a journal name joined to its domain. The source-checked
  headings appeared in every summary.
- Verified the local preview, both screenshot views, and the public GitHub Pages page. The live
  bundle matched the frozen comparison build when checked.
- Reproduced the missing Materials and Methods heading in Chromium with the reported PDF and
  verified the heading on PDF page 10 and References on page 27 after the fix. The 146-file run
  and the five holdout charts matched the preceding build. The final repository check passed
  24 Node tests.
- The Chromium course comparison under the repository subpath extracted five Huang headings and
  six Beydag-Tasoz headings, found Qiao Zhou and Anne Grapin-Botton as corresponding authors,
  and located Huang Figure 2 on PDF page 9 and Methods on page 33. The evidence screenshot is
  `output_review/course_comparison.webp`.
- At 1366 x 768, the review's summary, W2 prompt, and closed Details fit on screen; at 390 px,
  it had no horizontal overflow. One printed Beydag-Tasoz top-level heading, `Connecting organs
  and cell types`, remains undetected by the PDF heuristic and is treated as an estimate.
