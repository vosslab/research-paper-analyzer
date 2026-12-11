# Research paper analyzer usage

## Analyze one PDF

1. Choose one readable research-paper PDF.
2. Select **Analyze PDF**.
3. Scan the citation, four summary values, and section chart.
4. Decide whether a figure or table looks worth understanding and whether the paper explains how
   the authors obtained those data.
5. Open **Show details** for caption pages, subsection headings, author notes, or evidence.

The app analyzes the selected file in the browser. It does not upload the PDF, its filename, or its
extracted text. A link to PubMed opens only after you choose it and contains a public DOI or PMID.

Use a complete, born-digital PDF with selectable text. The app does not perform OCR, so an
image-only scan, protected file, or unusually encoded PDF may not yield a useful summary. Choose
another accessible copy when the app reports that text was not found or could not be read.

## Read the summary

The section bars use extracted character counts and the paper's detected main headings. Subsection
text counts toward its parent section. Detected subsection headings and page numbers appear in
**Show details**. References, figure/table-caption blocks, and supplement blocks stay outside the
chart so they cannot inflate the final main section.
When the body repeats a structured abstract's opening headings, the abstract labels stay under
**Abstract** and the body sections get their own bars.

<!-- screenshots:begin (managed by screenshot-docs) -->
![Expanded Show details with Methods subsections and a caption list locating Figure 2 on PDF page 9](screenshots/paper_details.webp)
<!-- screenshots:end -->

The citation comes from the selected PDF. Check an uncertain title, journal, or year against the
article's first page before applying the assignment's date requirement. A preprint can have a
different year from its published version.

Figure and table values are estimates from captions in the main article. Values may read **Partial**
when a PDF has unreadable pages or a layout that does not yield reliable text. A detected author,
location, article type, or section heading is also a clue to check, not a replacement for reading.

**Research candidate** means the extracted PDF has both Methods-like and Results-like evidence. It
does not identify the publisher's format or assign a probability. A letter can contain original
research, so use the printed article label when that distinction matters.

The journal value is OpenAlex's dated two-year mean citedness. The committed catalog currently
uses an OpenAlex Sources snapshot dated 2026-10-14 and reports the 2025 metric. It provides journal
context and does not decide whether a paper fits the assignment.

## Maintain journal data

Refresh the committed catalog before a course offering:

```sh
node devel/refresh_journal_metrics.mjs
```

The refresh script records the OpenAlex snapshot date in the catalog. Re-run the focused journal
matching test and the normal project checks after refreshing.

## Generate a local corpus report

The student site analyzes one selected PDF at a time. The corpus workflow is a maintainer tool for
checking many local PDFs. Its manifest is a private UTF-8 text file with one absolute PDF path per
nonblank line. It never copies the PDFs into this repository or sends their bytes to another origin.

Install the Playwright browsers once when the local machine does not already have Chromium:

```sh
./devel/setup_playwright.sh
```

Build the same Pages artifact that students use, run the manifest, then generate the offline report:

```sh
./build_github_pages.sh
node devel/run_paper_corpus.mjs research_paper_corpus.txt output_review/corpus_847/raw_results.json
node devel/report_paper_corpus.mjs --basenames \
  output_review/corpus_847/raw_results.json \
  docs/active_plans/audits/paper_corpus_847
```

Open [docs/active_plans/audits/paper_corpus_847/index.html](active_plans/audits/paper_corpus_847/index.html)
locally. [docs/active_plans/audits/paper_corpus_847/papers.csv](active_plans/audits/paper_corpus_847/papers.csv)
has one row for each manifest entry for spreadsheet review. `--basenames` keeps the versioned report
free of absolute workstation paths while preserving stable manifest row IDs. The raw JSON and manifest
stay ignored local artifacts because they contain private paths.

Each raw result has one of five statuses. `complete` means the browser rendered a summary without a
textless-page warning. `partial` means it rendered a summary with a textless-page count.
`image-only` renders a page-count-only scan summary and preserves the observed reason. `unreadable`
and `error` have no rendered report. `textlessPages` is that count, not invented page numbers: it is
zero for complete reports and unavailable when no report rendered. These are coverage states, not
accuracy grades. Citation fields, article type, headings, and counts remain extracted-PDF estimates.
A zero remains zero, while an unavailable value is recorded separately.

To compare a frozen, independently checked PDF sample with the completed run, use:

```sh
node devel/compare_paper_source_checks.mjs \
  output_review/corpus_847/raw_results.json \
  output_review/corpus_847/source_checks.json \
  output_review/corpus_847/source_check_comparison.json
```

The comparison is descriptive. It reports literal agreement and mismatches for its fixed sample; it
does not estimate corpus-wide accuracy.

The current versioned result is the [847-PDF corpus report](active_plans/audits/paper_corpus_847/README.md).
Its [detection metrics](active_plans/audits/paper_corpus_847/metrics.md) distinguish the full-corpus
page-count check from the independently labeled structural sample.
The separate [full-corpus metrics report](active_plans/audits/paper_corpus_847/full_corpus_metrics.md)
compares two frozen app snapshots against source reviews of all 847 PDFs. Its
[benchmark_luna_v1.json](active_plans/audits/paper_corpus_847/benchmark_luna_v1.json) supports
future comparisons with the same private labels. The labels are agent-generated, not
human-validated ground truth.

## Publish the site

The app is available at [Paper Snapshot on GitHub Pages](https://vosslab.github.io/research-paper-analyzer/).
The repository includes the [deploy-pages.yml](../deploy-pages.yml) workflow template for maintainers.
