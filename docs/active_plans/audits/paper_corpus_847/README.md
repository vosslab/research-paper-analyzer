# 847-PDF corpus report

This local run measures Paper Snapshot against every row in the supplied manifest. It records
extraction coverage and compares selected fields against independently checked PDFs.

## Artifacts

- [index.html](index.html) is the browsable table. Search by filename, title, or journal and filter
  by extraction status.
- [papers.csv](papers.csv) is the same 847-row result set for spreadsheet review.

The repository snapshot identifies each file by its manifest index and basename. The underlying
raw data, source-check records, and run ledger are local to the machine that generated the report.
See [corpus report instructions](../../../USAGE.md#generate-a-local-corpus-report).

## Run outcome

The final browser bundle ran locally in 46.24 seconds. The raw output contains all 847 manifest
indexes once and uses bundle SHA-256 `d57f61508af1aac7b96fd90f5503abf3eed01530fd2a7ca5ebe6dcd3d7dbbdec`.
The run recorded zero external requests and zero browser page errors.

| Status | Meaning | Papers |
| --- | --- | ---: |
| Complete | Selectable text was extracted from every PDF page. | 780 |
| Partial | A summary rendered, with one or more pages lacking selectable text. | 39 |
| Image-only | No selectable text was available. | 28 |
| Unreadable or error | No such result. | 0 |
| Total | Every manifest row is retained. | 847 |

The 819 complete or partial reports are the denominator for field availability below. The HTML,
CSV, and raw JSON also include all 28 image-only results.

| Source group | Total | Complete | Partial | Image-only |
| --- | ---: | ---: | ---: | ---: |
| `Documents/articles` | 143 | 128 | 14 | 1 |
| `Documents/CTF` | 454 | 416 | 14 | 24 |
| `Documents/teaching` | 250 | 236 | 11 | 3 |

The manifest contains 52 exact-byte duplicate groups, comprising 58 additional copies. It therefore
has 789 distinct PDF byte streams. The report has one result for each of the 847 supplied paths.

## Field availability

Availability means the app extracted a value. The source checks measure agreement with the PDF
for the fields that could be independently assessed.

| Summary fact | Available reports | Of 819 rendered reports |
| --- | ---: | ---: |
| Title | 816 | 99.6% |
| Journal | 191 | 23.3% |
| Publication year | 447 | 54.6% |
| At least one charted section | 691 | 84.4% |
| Methods-like section | 403 | 49.2% |
| Main-figure count | 800 | 97.7% |
| Main-table count | 796 | 97.2% |
| References character count | 666 | 81.3% |
| Compact affiliation location | 466 | 56.9% |
| Corresponding author | 249 | 30.4% |
| Reported study site | 0 | 0% |

`0` means the analyzer found no main figures or tables. Unavailable values are recorded separately.
The compact location uses a directly linked corresponding-author country when available, then the
most common affiliation country or region. The study-site rule produced no matches in this corpus.
The browser run measured PDF extraction and did not wait for the optional journal metric.
An export correction removed six cases where a metric year had populated a missing publication year.

## Section-chart behavior

The analyzer collects heading candidates before assigning sections. It uses numbering, style,
and position relative to other headings when selecting boundaries. A front-matter ISBN and a
Contents heading together identify a book outline. The app skips the article chart for those PDFs
and keeps independent caption counts when available.

The previous two tallest charts came from books and contained 42 and 20 bars. The final run
identified 15 book entries, leaving 691 charted reports and a maximum of 15 bars. The remaining
128 rendered reports did not receive a chart, including the 15 book entries and 113 reports with
insufficient evidence for a section chart. Heading agreement in the independent source sample is
32 of 46.

A separate five-PDF check exposed a structured abstract that repeated the body's heading sequence.
The analyzer now keeps those abstract labels within Abstract. In the checked preprint, the chart
fell from 19 bars to 8 and shows the body Methods starting on PDF page 4. A cover title still
appears as a false heading in that file.

The app identified separately headed auxiliary blocks in 69 rendered reports. It counts detected
caption blocks, supplements, and References apart from the surrounding research sections. Comparing
early runs exposed a failure where prose mentions and supplemental download notices cut off later
headings. The final rule avoids those cases and restores the main sections in three checked examples.

The requested out-of-manifest bioRxiv PDF demonstrates the changed boundary behavior:

| Fact | Measured result |
| --- | --- |
| Main figures | 4 |
| Materials and Methods | 40,217 extracted characters on PDF pages 10-20, down from 46,722 |
| Figure-caption block | 8,811 characters outside the chart on PDF pages 21-27 |
| References | 10,000 characters counted separately on PDF pages 27-31 |
| Compact author/location display | Gotthold Fl&auml;schner and 3 more, with Spain as the most common affiliation country |

All four corresponding-author names and the page-1 author notes remain in Details. The sentinel
browser analysis also recorded no external request.

## Independent source checks

The separate [full-corpus Luna metrics](full_corpus_metrics.md) report scores two frozen prediction
snapshots against source reviews of all 847 PDFs. Its versioned [benchmark_luna_v1.json](benchmark_luna_v1.json)
stores sanitized aggregate metrics for future comparison. These results remain separate from the
15-PDF sample below, and the report identifies the limits of its agent-generated labels.

The companion [detection metrics](metrics.md) report states the precision,
recall, sensitivity, and specificity measures that the available references
can support.

The 15 checks were selected by fixed manifest-order quantiles across the three source groups before
any analyzer output was consulted. The comparison is deliberately literal after case, punctuation,
diacritic, whitespace, and leading heading-number normalization. It measures agreement on this
specific sample.

| Field | Matched | Missing | Different | Unassessed |
| --- | ---: | ---: | ---: | ---: |
| Title | 9 | 0 | 6 | 0 |
| Journal | 1 | 9 | 1 | 4 |
| Year | 7 | 5 | 1 | 2 |
| Explicit article type | 1 | 0 | 0 | 14 |
| Expected References boundary | 7 | 0 | 0 | 8 |
| Major headings | 32 | 14 | 0 | 0 |

This separates presence from correctness. For example, all 15 checked PDFs received a title, but only
9 literal titles matched. Of the 11 checks with a source journal value, 1 matched, 9 were absent,
and 1 differed. Of the 13 checks with an established source year, 7 matched, 5 were absent, and 1
differed. Of 46 checked major headings, 32 matched and 14 were absent.

Concrete error patterns in the sample are title truncation on long two-column papers (for example,
the `gillespie05.pdf` title ends before its final phrase), weak or absent journal extraction despite a
printed masthead, and publication-year confusion between a 2013 article citation and a 2014 online
notice in `trns_2E25291.pdf`. Older scans also produce garbled title text and miss unfamiliar chapter
or technical-note headings.

## Article-type evidence

The app preserves explicit publisher labels. When the Methods and Results cues drive an inference,
the summary shows `Research candidate` with `Methods + Results`. The final run had 314 research
candidates and 460 undetermined formats among the 819 rendered results.

The frozen baseline had 418 PDFs with a detected Methods-like heading and more than three pages. That
set included four app-labeled Letters, two theses, and two reviews. The independent audit sampled
12 eligible PDFs across the three source groups. All 12 had source evidence supporting original
research and all 12 remained eligible in the final run. The five-page PDF at manifest index 660
explicitly prints `LETTER` and also contains Methods. Page count and a Methods heading can suggest
original research, while format comes from the publisher. The small conditional sample supports a
sample proportion only. Estimating a percentage for an individual upload would require a separate
calibration study.

## Interpretation

The app now gives students a compact paper snapshot while retaining its uncertainty: image-only PDFs,
missing fields, and unsupported article format are visible states. Use the PDF itself to verify the
citation and inspect the figure or table before deciding that a paper suits the assignment.
