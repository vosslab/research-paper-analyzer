## 2026-12-29

### Additions and New Features

- Split Other into 21 named formats and kept the historical benchmark grouping.
- Documented all [manuscript and article types](ARTICLE_TYPES.md) and linked the guide from
  the README and usage instructions.

## 2026-12-11

### Additions and New Features

- Added caption-based W2 questions about comparisons, sample sizes, and variation. Reviews
  prompt students to trace a claim. Explicit preprint notices appear beside the citation.
- Added PDF start pages to the section chart and a responsive grid for expanded details.
- Expanded article classification for publisher labels, book imprints, chapter cover sheets,
  and separate supplements. The report displays specific labels such as Technical Note.

- Added a System, Light, and Dark theme selector to Paper Snapshot. It follows the device
  setting by default and saves explicit choices in the browser.

- Added the corrected 847-PDF confusion matrix summary to the main README.

- Added the browser-only Paper snapshot application for BIOL 301 paper selection.
- Added local PDF text extraction, a concise paper-statistics summary, and an optional closed
  details disclosure with section, caption, author, and citation evidence.
- Added a committed OpenAlex journal catalog, a refresh command, and dated two-year mean
  citedness when a journal match is available.
- Added focused analysis and browser fixtures, including a text-readable synthetic PDF.
- Added a local 847-PDF browser corpus runner, an offline HTML/CSV report, and a deterministic
  comparison of a frozen independently checked source sample.
- Added the versioned [847-PDF corpus report](active_plans/audits/paper_corpus_847/README.md) with
  path-safe HTML and CSV artifacts that use manifest IDs and basenames instead of workstation paths.
- Added a [full-corpus metrics report](active_plans/audits/paper_corpus_847/full_corpus_metrics.md)
  and a sanitized [benchmark_luna_v1.json](active_plans/audits/paper_corpus_847/benchmark_luna_v1.json)
  for the original Luna comparison. Both are historical records of superseded scores.
- Added corrected full-corpus scores and a pinned benchmark for comparisons against the repaired
  source-label set. [corrected_metrics.md](active_plans/audits/paper_corpus_847/corrected_metrics.md)
  [benchmark_luna_v2.json](active_plans/audits/paper_corpus_847/benchmark_luna_v2.json)
- Refreshed the README opening and the captured summary and Details screenshots for the current
  compact report.

### Behavior or Interface Changes

- The first view is a scan-friendly summary: citation, four values, section-size bars, author and
  location lines, and the W2 reading prompt. Details remain closed until a student opens them.
- PDF bytes and extracted text stay in the browser. PubMed is an optional external link that a
  student opens from a detected public DOI or PMID.
- Section and total character values are extracted-text estimates. Figure and table values are
  main-article caption estimates. Image-only files receive a page-count-only scan summary, and
  poorly extractable pages are reported as partial.
- The shipped OpenAlex catalog has a 2026-10-14 source snapshot and displays the 2025
  `2yr_mean_citedness` metric. It is context, not a prestige tier or paper recommendation.
- The summary now calls inferred Methods-and-Results evidence **Research candidate**. It does not
  present that evidence as a publisher format or a per-paper percentage.
- The default location line now shows the corresponding author's country when found, otherwise the
  modal affiliation country or region. Full affiliation countries remain in Details.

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
- Keep References, caption/legend blocks, and supplemental blocks outside the section chart. Their
  extracted character counts stay available in Details without inflating a final main section.
- Refine auxiliary-boundary detection with general prose-continuation and download-notice checks.
  The chart keeps main-section ranges when an Appendix or Supplemental Information phrase is part of
  body text or a landing-page notice.
- Separate candidate heading detection from document-wide boundary selection. Formal ISBN front
  matter plus Contents identifies a book or chapter outline, so the app suppresses its article chart
  while retaining independently detected figures and tables.
- Keep structured abstract labels under Abstract when the opening heading sequence recurs in the
  body. The checked preprint now charts Methods on PDF page 4, where the main Methods begins.
- Read the paper's publication year from the citation text in corpus exports. The independently
  loaded OpenAlex metric has its own year.
- Keep a fully textless PDF useful by rendering its catalog page count in a scan-only summary.
  Derived citation, caption, section, and author facts remain unavailable.
- Recover captions split across a two-column gutter, standalone and Roman-numeral table captions,
  and main-bibliography boundaries when no printed heading is available. Screen prose callouts and
  appended supplementary captions from main-article counts.
- Resolve corresponding-author notes from explicit symbols, names, initials, and designated e-mail
  addresses while retaining multi-author correspondence notes.
- Use the local OpenAlex catalog to support PDF citation extraction through a unique ISSN or a
  printed journal name with issue evidence. Prefer an issue or citation year to online publication
  and copyright dates. Wait for catalog lookup before exporting corpus results.
- Resolve printed correspondence notes against the author byline and retain evidence for authors
  named by explicit markers, initials, and e-mail addresses.
- Distinguish body Methods from abstract headings and recognize appended supplement content.
  Improve caption detection for split labels, repeated captions, and in-text callouts.
- Screen bibliography entries when choosing the publication year, resolve conflicts between
  author markers and email matches, and exclude notice-only supplement headings from appended
  supplement detection.
- Check each corrected source label's `sourceBasename` against its manifest row before scoring.
  Update the usage guide and corpus audit to point to the corrected scores and generate new local
  HTML and CSV reports in an ignored output directory.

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
- The source audit found clusters of wrong-PDF labels and isolated title errors in Luna v1. The
  original broad score tables, HTML, and CSV remain marked as historical. The independent page
  counts and small-sample records use their own references.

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
- The local corpus runner preserves ordered manifest rows, status and reason evidence, and the empty
  external-request list. The final run used manifest SHA-256
  `32795faeeceb4fb8fdc2e0f89800a1e25dc33c9896287fdd55d25b64dc6e60e5` and bundle SHA-256
  `d57f61508af1aac7b96fd90f5503abf3eed01530fd2a7ca5ebe6dcd3d7dbbdec`. It produced 847 ordered
  rows in 46.24 seconds: 780 complete, 39 partial, and 28 image-only, with no unreadable or error rows
  or browser page errors. The versioned HTML and CSV each contain 847 rows.
- The formal book rule recognized 15 book or chapter entries and removed their article charts. The
  two former tallest charts had 42 and 20 rows and were verified books. The final corpus has 691
  charted reports, 128 other rendered reports without a chart, and a maximum chart height of 15 rows.
- A frozen 15-PDF source sample was compared with literal, normalized field checks. It found title
  matches for 9 of 15, journal matches for 1 of 11 assessed, year matches for 7 of 13 assessed,
  one directly comparable article-type match, References matches for 7 of 7 assessed, and 32 of 46
  expected non-reference headings. These are fixed-sample diagnostic results, not corpus-wide
  accuracy estimates.
- A stratified audit of 12 PDFs longer than three pages with a detected Methods-like heading found
  source evidence of original research in all 12. A five-page PDF printed as LETTER also contains
  Methods, so the rule remains evidence for a Research candidate rather than a format classifier or
  confidence percentage.
- Final integration checks passed: 64 Node tests, 1002 Python tests, and one final smoke run in each
  of Chromium, Firefox, and WebKit. An independent closeout also verified manifest order, hashes,
  847 raw/HTML/CSV rows, source comparison, and the reported-PDF sentinel.
- Added [metrics.md](active_plans/audits/paper_corpus_847/metrics.md): a Poppler page-count audit of
  all 847 PDFs and conservative precision, recall, sensitivity, and specificity tables for the
  independently labeled source sample.
