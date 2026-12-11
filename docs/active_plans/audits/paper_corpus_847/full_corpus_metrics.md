# Historical Luna v1 metrics

Use the corrected benchmark for corpus-wide detector comparisons. [corrected_metrics.md](corrected_metrics.md)

The Luna v1 source labels include records assigned to the wrong PDFs. The tables preserve the
historical results for two frozen Paper Snapshot builds. Those broad source-label scores are
invalid for accuracy estimates and build comparisons. The separate Poppler page-count check and
independently labeled small samples are recorded in [metrics.md](metrics.md).

## Source alignment findings

A later audit verified the manifest order and text packets against all 847 PDFs. In rows 341-374,
the 32 determinate titles duplicated titles from an earlier group, and the other two rows contained
unrelated source descriptions. In rows 789-794, the audit found consecutive wrong-source assignments
and additional label errors within the cluster. It also found isolated title errors elsewhere in
the corpus. A matching manifest hash and ordered row IDs established which PDFs should have been
reviewed. Comparing the labels with evidence from the PDFs exposed the incorrect assignments.

## Run provenance

| Frozen snapshot | Captured (UTC) | Browser bundle SHA-256 |
| --- | --- | --- |
| Baseline | 2026-12-11 18:34 | `2afa49acbb882f217d2ab322e2c904f5b824615cecab5f7dac6bcb558650abb7` |
| Later captured build | 2026-12-11 19:12 | `1a0a9bccbee8feae72a1791390300ebe60842f2d3bf2d0ec049579969b54fb99` |

Both immutable snapshots contain 847 ordered results and share manifest SHA-256
`32795faeeceb4fb8fdc2e0f89800a1e25dc33c9896287fdd55d25b64dc6e60e5`. The later captured build is
not a claim about the moving `dist/` directory or deployed site. The ordered source-label files
have SHA-256 `8a6ddc1b8e73b235967ecc4f2be4a7521130e1ffc93fb0e1df7e7b5831496be5`.

The label review used PDFs and Poppler packets. One shard exposed to app output during an initial
pass was independently replaced before scoring. Across 52 exact-byte duplicate groups, the review
masked 42 conflicting field/group decisions as unknown. The affected field denominators exclude
those values. Some source PDFs were scans or had incomplete text, which limited the review.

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

The historical all-category Luna comparison used 175 source-labeled type values. The evaluator also
reported a narrower article-type comparison with 48 determinate source records.

## Heading recall

Headings are independently verified examples, not an exhaustive inventory. An expected heading
that was not found counts as a miss; extra app headings are not scored. The measure supports recall
only, and its denominator is heading examples rather than papers.

| Snapshot | Verified headings | Matched / missing | Recall / sensitivity |
| --- | ---: | ---: | ---: |
| Baseline | 1,529 | 1,036 / 493 | 67.8% |
| Later captured build | 1,529 | 1,024 / 505 | 67.0% |

## Archived benchmark record

The historical benchmark stores the aggregate scores, frozen bundle identities, manifest hash, and
ordered source-label hash. The label records and PDF paths remain private.
[benchmark_luna_v1.json](benchmark_luna_v1.json)
