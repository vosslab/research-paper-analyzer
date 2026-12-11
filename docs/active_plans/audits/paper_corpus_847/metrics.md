# Detection metrics

This report compares the 847-PDF page-count catalog, a frozen 15-PDF development
sample, a six-PDF blind holdout, and a broader independent source-label check.
The holdout contains five assessable articles and one out-of-scope book. Labels,
raw results, source evidence, and PDF paths remain local.

## Definitions

Precision is TP / (TP + FP). Recall and sensitivity are TP / (TP + FN).
Specificity is TN / (TN + FP). Null source labels are excluded. An incorrect
exact count contributes one false positive and one false negative. References
detection means a bibliography boundary was emitted. It does not validate the
exact start page.

## Final bundle and page counts

The final browser bundle SHA-256 is
`d57f61508af1aac7b96fd90f5503abf3eed01530fd2a7ca5ebe6dcd3d7dbbdec`.
The local 847-PDF Chromium run completed in 46.2 seconds without external
requests. It produced 780 complete reports, 39 partial reports, and 28 scan-only
reports. Poppler supplied every page count, and the app matched all 847.

| Exact value | Reference items | TP | FP | FN | Precision | Recall / sensitivity |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Page count | 847 | 847 | 0 | 0 | 100.0% | 100.0% |

## Frozen development sample

These labels were fixed before detector changes. The primary table retains the
original frozen label values, including the original Table I count for row 257.

| Detection | PDFs | TP | FP | FN | TN | Precision | Recall | Specificity |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Main-figure count | 14 | 13 | 1 | 1 | N/A | 92.9% | 92.9% | N/A |
| Main-table count | 14 | 13 | 1 | 1 | N/A | 92.9% | 92.9% | N/A |
| Figure presence | 14 | 13 | 0 | 0 | 1 | 100.0% | 100.0% | 100.0% |
| Table presence | 14 | 8 | 0 | 0 | 6 | 100.0% | 100.0% | 100.0% |
| Methods-like heading | 14 | 8 | 0 | 1 | 5 | 100.0% | 88.9% | 100.0% |
| Bibliography detected | 14 | 13 | 0 | 0 | 1 | 100.0% | 100.0% | 100.0% |
| Supplement block | 14 | 1 | 0 | 0 | 13 | 100.0% | 100.0% | 100.0% |
| Corresponding-author designation | 12 | 7 | 0 | 0 | 5 | 100.0% | 100.0% | 100.0% |

All seven independently named corresponding authors in this sample had a
correct emitted identity, including printed abbreviations that map to the source
names. Source reinspection found two tables in row 257 rather than one. The
primary table remains 13/14 with the frozen label. With the corrected label the
final exact table count is 14/14. The baseline was incorrect under either label.

The frozen comparison also found 9/15 exact titles, 1/11 exact journals, 7/13
exact publication years, 1/1 explicit article formats, and 32/46 expected main
headings. These diagnostics use literal normalized matching and are separate
from the structural detection table.

The previous Methods recall was 6/9, or 66.7%, under a narrower scorer than the
detector. Rescoring the preserved baseline with the final predicate gives 8/9
recall, 8/9 precision, and 4/5 specificity. The final bundle keeps 8/9 recall
and improves precision and specificity to 100.0% by removing the false positive.

## Blind holdout

The holdout labels cover manifest IDs 58, 124, 245, 479, 689, and 813. Their
PDF byte hashes are distinct from the development PDFs. ID 689 is a book, so its
null article-level labels leave five scored PDFs.

| Detection | PDFs | TP | FP | FN | TN | Precision | Recall | Specificity |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Main-figure count | 5 | 4 | 1 | 1 | N/A | 80.0% | 80.0% | N/A |
| Main-table count | 5 | 5 | 0 | 0 | N/A | 100.0% | 100.0% | N/A |
| Figure presence | 5 | 5 | 0 | 0 | 0 | 100.0% | 100.0% | N/A |
| Table presence | 5 | 3 | 0 | 0 | 2 | 100.0% | 100.0% | 100.0% |
| Methods-like heading | 5 | 4 | 0 | 0 | 1 | 100.0% | 100.0% | 100.0% |
| Bibliography detected | 5 | 4 | 0 | 1 | 0 | 100.0% | 80.0% | N/A |
| Supplement block | 5 | 0 | 0 | 0 | 5 | N/A | N/A | 100.0% |
| Corresponding-author designation | 5 | 2 | 0 | 1 | 2 | 100.0% | 66.7% | 100.0% |

The three positive holdout correspondence labels have a separate identity
result. James K. Stoops was correct. `Leeds LS` was a postal fragment in place
of Richard M. Jackson, and David M. Rekosh was missed. Identity correctness is
1/3. The app emitted one correct identity out of two nonempty values. No detector
tuning used these holdout labels.

## Broader source-label check

An independent 847-row source-label set was scored against the preserved
baseline bundle and final bundle with the same labels. The committed
[benchmark metadata](benchmark_luna_v1.json) records the matching label hash
and provenance. Coverage is 600 figure counts, 570 table counts, 670 Methods,
695 bibliography, 760 supplement, and 682 corresponding-author labels.
The labels were independently agent-reviewed and have uneven field coverage.

| Detection | Baseline precision | Final precision | Baseline recall | Final recall |
| --- | ---: | ---: | ---: | ---: |
| Main-figure count | 63.8% | 77.6% | 62.5% | 76.0% |
| Main-table count | 73.5% | 87.0% | 70.9% | 84.4% |
| Figure presence | 98.7% | 98.9% | 95.5% | 96.9% |
| Table presence | 95.7% | 92.6% | 64.4% | 92.6% |
| Methods-like heading | 72.9% | 74.0% | 85.2% | 83.4% |
| Bibliography detected | 99.5% | 99.5% | 81.1% | 89.7% |
| Supplement block | 13.5% | 17.9% | 20.8% | 29.2% |
| Corresponding-author designation | 85.5% | 94.9% | 34.4% | 54.5% |

Methods recall declines 1.8 percentage points while precision rises 1.1 points.
Table-presence recall rises 28.2 points with a 3.1-point precision decline.
The detector emitted 39 supplement positives, seven confirmed by the broad
labels. These labels do not establish ground truth for every PDF fact.

## Reproduce

```sh
./build_github_pages.sh
node devel/run_paper_corpus.mjs research_paper_corpus.txt \
  output_review/corpus_847/raw_results.json
node devel/count_corpus_pdf_pages.mjs research_paper_corpus.txt \
  output_review/corpus_847/page_reference.json
node devel/compare_paper_source_checks.mjs \
  output_review/corpus_847/raw_results.json \
  output_review/corpus_847/source_checks.json \
  output_review/corpus_847/source_check_comparison.json
node devel/evaluate_paper_corpus.mjs \
  output_review/corpus_847/raw_results.json \
  output_review/corpus_847/source_check_comparison.json \
  output_review/corpus_847/page_reference.json \
  output_review/corpus_847/evaluation.json \
  output_review/corpus_847/metric_labels_a.json \
  output_review/corpus_847/metric_labels_b.json \
  output_review/corpus_847/metric_labels_c.json
node devel/evaluate_paper_corpus.mjs --structural-only \
  output_review/corpus_847/raw_results.json \
  output_review/corpus_847/blind_structural_evaluation.json \
  output_review/corpus_847/blind_check_a.json \
  output_review/corpus_847/blind_check_b.json
node devel/evaluate_full_paper_corpus.mjs \
  research_paper_corpus.txt \
  output_review/corpus_847/raw_results.json \
  output_review/corpus_847/page_reference.json \
  output_review/corpus_847/full_luna/reviewed_labels \
  output_review/corpus_847/final_detector_scores/final
```
