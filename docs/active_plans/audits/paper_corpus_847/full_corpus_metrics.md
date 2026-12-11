# Full-corpus detection metrics

This report compares two frozen Paper Snapshot builds using Luna agent-reviewed source labels for
this 847-PDF collection. Treat the scores as a diagnostic reference for this corpus, and check
source examples before applying conclusions elsewhere. Keep the earlier [15-PDF sample](metrics.md)
separate.

## Run provenance

| Frozen snapshot | Captured (UTC) | Browser bundle SHA-256 |
| --- | --- | --- |
| Baseline | 2026-12-11 18:34 | `2afa49acbb882f217d2ab322e2c904f5b824615cecab5f7dac6bcb558650abb7` |
| Later captured build | 2026-12-11 19:12 | `1a0a9bccbee8feae72a1791390300ebe60842f2d3bf2d0ec049579969b54fb99` |

Both immutable snapshots contain 847 ordered results and share manifest SHA-256
`32795faeeceb4fb8fdc2e0f89800a1e25dc33c9896287fdd55d25b64dc6e60e5`. The later captured build is
not a claim about the moving `dist/` directory or deployed site. The ordered source-label files
have SHA-256 `8a6ddc1b8e73b235967ecc4f2be4a7521130e1ffc93fb0e1df7e7b5831496be5`.

Reviewers labeled from source PDFs, with Poppler text packets as navigation aids; they did not use
app predictions. One shard was exposed to app output during an initial pass and was independently
replaced before scoring. Reviewers marked unknowns rather than guessing. Across 52 exact-byte
duplicate groups, 42 conflicting determinate field/group decisions were masked as unknown before
scoring. These masked values are excluded from the affected field's denominator. Some source PDFs
were scans or had incomplete text; source reviewers could not establish every value in every file.

## Binary detection results

For a positive decision, precision is `TP / (TP + FP)`, recall and sensitivity are `TP / (TP + FN)`,
and specificity is `TN / (TN + FP)`. Each cell shows the percentage and each row shows the confusion
counts and determinate source support. Source `null` values are excluded. A missing app prediction
counts as a negative decision; figure/table prediction unavailability is shown separately. `N/A`
means no verified negative denominator exists.

| Detection | Snapshot | n (positive / negative) | TP / FP / FN / TN | Precision | Recall / sensitivity | Specificity | Unavailable |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Main figures present | Baseline | 600 (576 / 24) | 550 / 7 / 26 / 17 | 98.7% | 95.5% | 70.8% | 12 |
| Main figures present | Later captured build | 600 (576 / 24) | 550 / 7 / 26 / 17 | 98.7% | 95.5% | 70.8% | 12 |
| Main tables present | Baseline | 570 (309 / 261) | 199 / 9 / 110 / 252 | 95.7% | 64.4% | 96.6% | 20 |
| Main tables present | Later captured build | 570 (309 / 261) | 199 / 9 / 110 / 252 | 95.7% | 64.4% | 96.6% | 20 |
| Methods heading present | Baseline | 670 (325 / 345) | 277 / 103 / 48 / 242 | 72.9% | 85.2% | 70.1% | 0 |
| Methods heading present | Later captured build | 670 (325 / 345) | 269 / 96 / 56 / 249 | 73.7% | 82.8% | 72.2% | 0 |
| References present | Baseline | 695 (687 / 8) | 557 / 3 / 130 / 5 | 99.5% | 81.1% | 62.5% | 0 |
| References present | Later captured build | 695 (687 / 8) | 573 / 3 / 114 / 5 | 99.5% | 83.4% | 62.5% | 0 |
| Appended supplement present | Baseline | 760 (24 / 736) | 5 / 32 / 19 / 704 | 13.5% | 20.8% | 95.7% | 0 |
| Appended supplement present | Later captured build | 760 (24 / 736) | 7 / 32 / 17 / 704 | 17.9% | 29.2% | 95.7% | 0 |
| Corresponding author identified | Baseline | 682 (413 / 269) | 142 / 24 / 271 / 245 | 85.5% | 34.4% | 91.1% | 0 |
| Corresponding author identified | Later captured build | 682 (413 / 269) | 78 / 8 / 335 / 261 | 90.7% | 18.9% | 97.0% | 0 |

## Exact-value results

Exact matching normalizes case, diacritics, punctuation, and spacing. A reported but wrong value
counts as one false positive and one false negative; a missing value counts as a false negative.
These checks have no verified negative class, so specificity is not defined. `Unassessed` is
847 minus `assessed`, including unknown and inapplicable source values. `Reportable` is the number
of app values returned. MAE (mean absolute error) applies to counts and uses only returned values.

| Field | Snapshot | Matched / missing / different | Assessed / unassessed | Reportable | Precision | Recall / sensitivity | Specificity | MAE |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Title | Baseline | 435 / 28 / 343 | 806 / 41 | 778 | 55.9% | 54.0% | N/A | N/A |
| Title | Later captured build | 435 / 28 / 343 | 806 / 41 | 778 | 55.9% | 54.0% | N/A | N/A |
| Journal | Baseline | 108 / 567 / 60 | 735 / 112 | 168 | 64.3% | 14.7% | N/A | N/A |
| Journal | Later captured build | 108 / 567 / 60 | 735 / 112 | 168 | 64.3% | 14.7% | N/A | N/A |
| Publication year | Baseline | 388 / 331 / 38 | 757 / 90 | 426 | 91.1% | 51.3% | N/A | N/A |
| Publication year | Later captured build | 388 / 331 / 38 | 757 / 90 | 426 | 91.1% | 51.3% | N/A | N/A |
| Article type, all-category check | Baseline | 39 / 136 / 0 | 175 / 672 | 39 | 100.0% | 22.3% | N/A | N/A |
| Article type, all-category check | Later captured build | 39 / 136 / 0 | 175 / 672 | 39 | 100.0% | 22.3% | N/A | N/A |
| PDF page count | Baseline | 819 / 28 / 0 | 847 / 0 | 819 | 100.0% | 96.7% | N/A | 0.00 |
| PDF page count | Later captured build | 847 / 0 / 0 | 847 / 0 | 847 | 100.0% | 100.0% | N/A | 0.00 |
| Main figure count | Baseline | 375 / 12 / 213 | 600 / 247 | 588 | 63.8% | 62.5% | N/A | 0.89 |
| Main figure count | Later captured build | 441 / 12 / 147 | 600 / 247 | 588 | 75.0% | 73.5% | N/A | 0.68 |
| Main table count | Baseline | 404 / 20 / 146 | 570 / 277 | 550 | 73.5% | 70.9% | N/A | 0.67 |
| Main table count | Later captured build | 404 / 20 / 146 | 570 / 277 | 550 | 73.5% | 70.9% | N/A | 0.67 |

The evaluator also has a narrower article-type comparison with 48 determinate records from the
cross-field source comparison. The all-category Luna check above uses 175 source-labeled type values
and is the more useful type-coverage measure. The shipped app's article type remains uncertain for
most PDFs; the exact-check precision here does not make the returned label more complete.

## Heading recall

Headings are independently verified examples, not an exhaustive inventory. An expected heading
that was not found counts as a miss; extra app headings are not scored. The measure supports recall
only, and its denominator is heading examples rather than papers.

| Snapshot | Verified headings | Matched / missing | Recall / sensitivity |
| --- | ---: | ---: | ---: |
| Baseline | 1,529 | 1,036 / 493 | 67.8% |
| Later captured build | 1,529 | 1,024 / 505 | 67.0% |

## Compare future builds

The sanitized [benchmark_luna_v1.json](benchmark_luna_v1.json) stores the exact aggregate metrics,
frozen bundle identities, manifest fingerprint, and ordered source-label fingerprint. The label
records and PDF paths remain private. After evaluating a new build against the same pinned labels,
compare it with the baseline snapshot using:

```sh
./build_github_pages.sh
node devel/run_paper_corpus.mjs \
  LOCAL_ONLY/paper_corpus_847/luna_v1/manifest.txt \
  output_review/corpus_847/full_luna/predictions/new_build.json

node devel/evaluate_full_paper_corpus.mjs \
  LOCAL_ONLY/paper_corpus_847/luna_v1/manifest.txt \
  output_review/corpus_847/full_luna/predictions/new_build.json \
  LOCAL_ONLY/paper_corpus_847/luna_v1/page_reference.json \
  LOCAL_ONLY/paper_corpus_847/luna_v1/labels \
  output_review/corpus_847/full_luna/scores/new_build

node devel/compare_full_corpus_benchmark.mjs \
  docs/active_plans/audits/paper_corpus_847/benchmark_luna_v1.json \
  output_review/corpus_847/full_luna/scores/new_build/summary.json current
```

The comparison rejects a different manifest, label fingerprint, metric definition, or metric set.
It reports changes in precision, recall/sensitivity, specificity, and support; null measures stay
null. The example compares against the later frozen snapshot; pass `baseline` to select the older
snapshot. The comparator was exercised on both frozen builds. It compared 47 defined metrics; 21
had nonzero deltas between snapshots. Replaying either snapshot against its matching entry returned
zero deltas and byte-identical summary and per-paper score files. If scoring definitions change,
rerun both archived snapshots with the updated evaluator before comparing future builds.

## Interpretation

Journal-name recall is 14.7%, corresponding-author recall is 18.9% in the later snapshot, and
appended-supplement recall is 29.2%. Figure/table presence is more reliable than exact caption
counts. The later snapshot raises figure-count recall by 11.0 percentage points and reference
recall by 2.3 points. Methods recall falls by 2.5 points, and corresponding-author recall falls by
15.5 points while precision rises by 5.2 points. These scores show where the analyzer may need
work. Review source examples before changing general rules, and keep each future comparison pinned
to this manifest and label set.
