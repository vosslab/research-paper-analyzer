# Plan: Research paper analyzer summary

## Context

BIOL 301 students choose one complete research paper in W2 and return to it through W6. This
GitHub Pages app gives them a high-level statistical summary of an uploaded PDF before they decide
whether to read it closely.

## Objectives

- Show a scan-friendly, one-screen summary rather than another dense paper-like report.
- Keep PDF analysis in the browser and expose source evidence only when a student asks for it.
- Produce a Pages artifact that can be checked locally without a human review gate.

## Design philosophy

Apply Keep It Simple and the scientific method. The implementation starts with a small extraction
pipeline and fixed sample data, then compares a Huang preprint and the Beydag-Tasoz review in the
browser before adding layout handling beyond demonstrated failures.

## Scope

The default summary shows:

- The title, journal, publication year, and dated OpenAlex two-year mean citedness when matched.
- Four prominent values for article type, PDF pages, main-article figures, and main-article tables.
- A horizontal section chart that uses printed headings and character counts. References appear
  separately from charted sections. Caption and supplement blocks also remain outside the chart.
- Corresponding authors and one compact location: the corresponding author's country when found,
  otherwise the modal affiliation country or region. Details retain the full affiliation evidence.
- The W2 reading question: Can you find one figure or table you want to understand and see how
  the authors got those data?

One closed native disclosure holds pages, captions, Methods subsections, author notes, original-data
evidence, and the optional PubMed link. It opens a DOI or PMID search in a separate tab. The app
does not upload PDF bytes or extracted text.

## Non-goals

- OCR, multi-file processing, PDF annotation, and an embedded PDF reader.
- Automated approval of a paper or automated scientific interpretation.
- A journal prestige tier derived from the numeric journal metric.

## Current state summary

The application now has local PDF extraction, paper analysis, a one-screen renderer, a dated OpenAlex
catalog, and a public Pages site. The current heading logic detected the previously missed
`Connecting organs and cell types` review heading in the latest comparison. PDF extraction remains an
estimate and the corpus work below tests its coverage on substantially more layouts.

## Architecture boundaries and ownership

### Mapping (milestones -> components)

| Milestone | Component | Review boundary |
| --- | --- | --- |
| M1 | Shared report contract | Typed report values and page evidence |
| M2 | PDF extraction | Local PDF text and positioned lines |
| M3 | Paper statistics | Sections, captions, authors, locations, and article type |
| M4 | Journal catalog | Versioned OpenAlex-derived metrics |
| M5 | Summary interface | One-screen stats, bars, and closed details |
| M6 | Browser verification | Local-file workflow and responsive presentation |
| M7 | Release artifact | Pages-ready `dist/` under project subpath |

### File scope

| File or directory | Intended change | Canonical source |
| --- | --- | --- |
| `src/` | Browser application, local extraction, analysis, and rendering | TypeScript source |
| `data/` | Compact journal metric catalog | OpenAlex snapshot refresh script |
| `devel/refresh_journal_metrics.mjs` | Journal catalog refresh command | OpenAlex snapshot |
| `devel/run_paper_corpus.mjs` | Local Chromium corpus runner | Built `dist/` and private path manifest |
| `devel/report_paper_corpus.mjs` | Offline corpus HTML and CSV generator | Raw corpus JSON only |
| `tests/` | Focused Node and Playwright checks | Stable summary behavior |
| `docs/USAGE.md` | Student and maintainer guidance | Application behavior |

## Milestone plan

| M | Title | Summary | Goal |
| --- | --- | --- | --- |
| M1 | Define report values | Add the shared strict TypeScript report contract. | Producers and the summary use one report shape. |
| M2 | Extract local PDF text | Read selected PDF pages and maintain page evidence. | A readable PDF produces ordered text without network transfer. |
| M3 | Calculate paper stats | Recognize sections, count characters, and locate captions. | Counts and labels remain conservative when extraction is incomplete. |
| M4 | Build journal metrics | Generate and match a compact dated catalog. | Matched journals show a sourced metric. |
| M5 | Render sample summary | Build the summary from planned sample data before PDF wiring. | The summary is scan-friendly with Details closed. |
| M6 | Compare course papers | Run Huang and Beydag-Tasoz through the app. | Check whether the review chart is too tall to scan and record the outcome. |
| M7 | Verify Pages artifact | Run type, Node, browser, Python, and build checks. | A locally served production artifact works at the project subpath. |
| M8 | Run the local corpus | Analyze every path in the supplied manifest with the built browser app. | One raw status result exists for every manifest entry, with no external requests. |
| M9 | Generate the corpus report | Render offline HTML and CSV from the raw result only. | The report has every result row, distinguishes zero from unavailable, and filters safely. |
| M10 | Check sampled sources | Freeze a mixed source sample before comparing it with the analyzer output. | Coverage and agreement are reported separately, with printed-PDF evidence for each sampled field. |

Parallel-plan ready: yes. M2 and M4 do not share mutable product files after the report contract is
available. M5 starts from sample data and joins live analysis after M3.

## Test and verification strategy

- Use a synthetic PDF fixture for deterministic section, caption, and replacement-file checks.
- Use Huang and Beydag-Tasoz as manual-style browser evidence, then retain only automated checks
  that protect stable behavior.
- Confirm Details is closed initially, keyboard-operable, and exposes the same values as the
  summary.
- Confirm local analysis sends no cross-origin request. The PubMed action creates a link from only
  the DOI or PMID.
- Run `./check_codebase.sh`, `./build_github_pages.sh`, `./run_playwright_tests.sh --build`, and
  `source source_me.sh && python3 -m pytest tests/` before release evidence is recorded.
- Build the artifact, run `node devel/run_paper_corpus.mjs research_paper_corpus.txt
  output_review/corpus_847/raw_results.json`, then run `node devel/report_paper_corpus.mjs --basenames
  output_review/corpus_847/raw_results.json docs/active_plans/audits/paper_corpus_847`.
- Require one result for every nonblank manifest row, a reason for every non-complete status, an empty
  external-request list, and equal raw JSON, HTML, and CSV row counts. Compare a frozen source sample
  with printed PDF pages before making any correctness claim.

## Risk register

| Risk | Impact | Trigger | Owner | Mitigation |
| --- | --- | --- | --- | --- |
| Complex review headings make the chart too tall | The first screen stops being scannable | Beydag-Tasoz comparison | Summary owner | Measure the rendered chart and collapse low-level headings only if the comparison supports it. |
| PDF layout changes text order | Counts or evidence pages become misleading | Sample comparison fails | Extraction owner | Mark the affected data partial or unavailable. |
| Journal match is ambiguous | Metric could be assigned to the wrong journal | Duplicate normalized titles | Catalog owner | Match ISSN first and leave ambiguous title-only matches unavailable. |
| Corpus input is private or incomplete | The report could expose paths or hide a missing PDF | Local manifest or file read | Corpus owner | Keep manifest and outputs local, retain every row, and record the observed reason. |
| Corpus coverage is mistaken for accuracy | A high completion count could overstate extraction quality | Batch run finishes | Corpus owner | Freeze a mixed source-checked sample before comparison and report mismatches by field. |

## Rollout and release checklist

- [x] Build and inspect the summary from sample data.
- [x] Compare Huang and Beydag-Tasoz in the browser.
- [x] Complete the focused first-page Abstract filtering correction.
- [x] Rerun the final repository checks and Pages build.
- [x] Serve `dist/` beneath the repository project path and run the final browser smoke check.
- [x] Record results in `docs/CHANGELOG.md` and this ledger.
- [x] Build the current artifact and run all manifest entries through the browser runner.
- [x] Generate the offline HTML and CSV report from the raw result.
- [x] Compare the frozen mixed source sample and record field-level agreement and mismatches.
- [x] Obtain an integration review of corpus row coverage, output consistency, and report limits.

## Documentation close-out requirements

- Active plan and ledger: this file.
- Student and maintainer instructions: [docs/USAGE.md](../../USAGE.md).
- Change record: [docs/CHANGELOG.md](../../CHANGELOG.md).
- Archive this plan only after the release artifact and verification evidence are complete.

## Execution ledger

| Workstream | State | Evidence | Next action |
| --- | --- | --- | --- |
| Shared report contract | Complete | Strict TypeScript report values drive analysis and rendering | None |
| PDF normalization and fixtures | Complete | Synthetic fixture plus the Huang and Beydag-Tasoz born-digital PDFs | Continue measuring unfamiliar layouts in the corpus |
| Semantics and Node checks | Complete | Final `check_codebase.sh`: 10 Node tests passed; five pre-existing `tools/html_to_pdf.mjs` no-console warnings remain | None |
| Journal catalog | Complete | OpenAlex Sources catalog: 2026-10-14 snapshot, 2025 metric | Refresh before a later offering if needed |
| Summary and controller | Complete | Final compact view keeps summary, prompt, and closed Details within 1366 x 768 | None |
| Browser comparison | Complete | Chromium subpath comparison recovered Huang's five headings and Beydag-Tasoz's printed `Connecting organs and cell types` heading | None |
| Browser verification | Complete | Playwright smoke passed in Chromium, Firefox, and WebKit, including delayed OpenAlex loading | None |
| Final integration | Complete | `build_github_pages.sh`, clean scratch `npm ci`, and 974 Python tests passed; newest `dist/` and 1440 x 988 screenshot validated | None |
| Corpus runner | Complete | 847 ordered manifest rows produced 780 complete, 39 partial, and 28 image-only results in about 45 seconds with no external requests | Retain local artifacts for follow-up checks |
| Corpus report | Complete | The path-safe versioned [corpus report](../audits/paper_corpus_847/README.md) has 847 HTML and CSV rows with stable IDs and basenames | Use local filtering and CSV review as needed |
| Source comparison | Complete | A frozen source sample is compared with literal field checks; results remain descriptive rather than corpus-wide accuracy | Use mismatch evidence to prioritize future extraction work |
| Corpus integration review | Complete | Independent review verified exact manifest order, final hashes, 847 raw/HTML/CSV rows, source comparison, and the reported-PDF sentinel | None |

## Comparison observations

- The Huang fixture is the official 2022 bioRxiv preprint, not its later published journal version.
- The Beydag-Tasoz fixture is the published 2023 review.
- After the focused correction, the adjacent compact comparison extracted Huang's five headings and
  recovered Beydag-Tasoz's printed `Connecting organs and cell types` heading. Huang's corresponding
  author is Qiao Zhou; Beydag-Tasoz's is Anne Grapin-Botton. Huang Figure 2 is on PDF page 9 and
  Methods on page 33.
- The review summary, W2 prompt, and closed Details fit at 1366 x 768 (report bottom y=719); the
  390 px mobile view had no horizontal overflow.
- The latest comparison detects Beydag-Tasoz's printed top-level `Connecting organs and cell types`
  heading. The corpus source checks still measure false-positive and missing headings on other layouts.

## Corpus execution appendix

The corpus is a maintainer-only local review path. `research_paper_corpus.txt` contains one private
absolute PDF path per nonblank line. It is neither a student feature nor a Pages asset.

| Artifact | Implementation | Acceptance condition |
| --- | --- | --- |
| Browser runner | `devel/run_paper_corpus.mjs` serves `dist/` from loopback and drives the file input in Chromium. | `raw_results.json` records every manifest index once, a status and reason for every unsuccessful row, hashes for the manifest and bundle, no external request origins, and a textless-page count without fabricated page numbers. |
| Offline report | `devel/report_paper_corpus.mjs` transforms only `raw_results.json`. | `index.html` and `papers.csv` have one row per raw result, retain zero versus unavailable values, and escape PDF text. |
| Source checks | `output_review/corpus_847/source_checks.json` is created before analyzer comparison. | A reproducible mixed sample records printed title, venue, year, format evidence, and major headings with page evidence. |
| Closeout | `output_review/corpus_847/execution.md` records command evidence and limits. | A fresh integration review confirms count, reason, origin, report-consistency, and source-check contracts. |

The versioned result is [paper_corpus_847/README.md](../audits/paper_corpus_847/README.md). It exposes
only manifest indexes and basenames. The raw JSON, PDF paths, source checks, and execution ledger stay
local because they contain private workstation details.
