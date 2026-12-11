# Corrected corpus detection metrics

This report supersedes [full_corpus_metrics.md](full_corpus_metrics.md) for this 847-PDF
audit. The v2 comparison uses one corrected source reference and one scorer for both frozen
Paper Snapshot captures. The before capture is later than both captures in the v1 report.
Changes between the v1 and v2 reports reflect differences in source labels, builds, or scoring.

Journal recall rose from 16.1% to 52.6% and publication-year recall rose from
52.4% to 76.9%. Corresponding-author designation recall rose from
55.2% to 79.3%, with 94.6% precision in the after capture.

## Source review and provenance

The alignment audit verified manifest order against all 847 PDF paths and packet headers.
Fresh `pdftotext -layout -enc UTF-8` extraction confirmed the packet text after two
line-ending conversions. The audit found two clusters of wrong-source labels and several
isolated errors. The gpt-6-luna agents relabeled 68 rows across the two affected batches.
The gpt-6.2-sol agents checked rubric decisions, relabeled nine isolated rows, reviewed
152 supplement labels, and independently verified two metadata
corrections flagged during the pilot. Reviewers used searchable text, rendered pages,
and OCR where needed.

Assembly verified the source basename and path for all 847 labels, along with titles
and heading page bounds for the replaced rows. It masked 2 unprinted
titles from supplemental files and suppressed 2
conflicting field decisions across 52 exact-byte duplicate groups.
Earlier unknown values remain excluded unless new source evidence resolved them.

This is a diagnostic benchmark on a corpus used during detector development. Replacement
decisions came from independent agent review of the source PDFs. Most rows retain prior Luna
agent labels, and the alignment screen primarily checks PDF identity and titles. Human label
adjudication and a held-out evaluation remain open. Differences in source quality and
applicability limit each field's support. Repeated PDFs remain in the document totals.
Five supplement cases from the corpus informed the final detector tuning.

| Capture | Captured UTC | Browser bundle SHA-256 | Raw predictions SHA-256 |
| --- | --- | --- | --- |
| Before | `2026-12-11T19:26:25.482Z` | `d57f61508af1aac7b96fd90f5503abf3eed01530fd2a7ca5ebe6dcd3d7dbbdec` | `e048679203401e26b9685101e80a09e363860def0d4cbe7afe7f5ff7a91dfc05` |
| After | `2026-12-11T20:03:01.903Z` | `bd49520c94f4310fcc786cb35fdf2295870a59442cd8877cb92166969e2cbafc` | `f6488d94f63bfefd0e1e60f30da4a4da9cbb306c7ceae375b55f2fca0f500918` |

The text manifest SHA-256 is `32795faeeceb4fb8fdc2e0f89800a1e25dc33c9896287fdd55d25b64dc6e60e5`.
The ordered v2 label files have SHA-256 `2f3c4dd466ea8c3e0f311aa48689ec81626d6b3609d858f65aee21a21aec999f`.
The benchmark pins the alignment report and label assembly receipt by hash.
[benchmark_luna_v2.json](benchmark_luna_v2.json)

## Binary detection

Precision is TP / (TP + FP), recall (sensitivity) is TP / (TP + FN), and specificity is
TN / (TN + FP). Null source labels are excluded. The scorer treats an unavailable app result as a
negative decision and counts unavailable figure and table predictions separately. Caption presence
comes from a positive main-paper figure or table count. The corresponding-author measure checks
whether the app returns any name when the PDF explicitly designates a corresponding author.
References presence and appended supplement presence are also binary. Supplement labels require
identifiable supplemental material physically appended to the PDF.

The same heading predicates from the v2 evaluator classify Methods and supplement evidence in
both saved outputs. The resulting differences measure the two exports with those common scoring
rules. Specificity can change substantially when a field has few labeled negatives.

| Detection | Capture | Assessed (positive / negative) | TP / FP / FN / TN | Precision | Recall | Specificity | Unavailable |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Main figures present | Before | 607 (588 / 19) | 571 / 1 / 17 / 18 | 99.8% | 97.1% | 94.7% | 12 |
| Main figures present | After | 607 (588 / 19) | 574 / 1 / 14 / 18 | 99.8% | 97.6% | 94.7% | 12 |
| Main tables present | Before | 572 (296 / 276) | 290 / 21 / 6 / 255 | 93.2% | 98.0% | 92.4% | 17 |
| Main tables present | After | 572 (296 / 276) | 292 / 21 / 4 / 255 | 93.3% | 98.6% | 92.4% | 17 |
| Methods heading present | Before | 676 (337 / 339) | 290 / 90 / 47 / 249 | 76.3% | 86.1% | 73.5% | 0 |
| Methods heading present | After | 676 (337 / 339) | 303 / 78 / 34 / 261 | 79.5% | 89.9% | 77.0% | 0 |
| References present | Before | 695 (689 / 6) | 618 / 1 / 71 / 5 | 99.8% | 89.7% | 83.3% | 0 |
| References present | After | 695 (689 / 6) | 621 / 1 / 68 / 5 | 99.8% | 90.1% | 83.3% | 0 |
| Appended supplement present | Before | 748 (10 / 738) | 7 / 32 / 3 / 706 | 17.9% | 70.0% | 95.7% | 0 |
| Appended supplement present | After | 748 (10 / 738) | 10 / 0 / 0 / 738 | 100.0% | 100.0% | 100.0% | 0 |
| Corresponding-author designation present | Before | 682 (420 / 262) | 232 / 7 / 188 / 255 | 97.1% | 55.2% | 97.3% | 0 |
| Corresponding-author designation present | After | 682 (420 / 262) | 333 / 19 / 87 / 243 | 94.6% | 79.3% | 92.7% | 0 |

The after capture detected all 10 confirmed appended supplements.
It also flagged 17 PDFs with unknown supplement labels. Those flags
fall outside the precision, recall, and specificity denominators.

## Corresponding-author identity sample

For a separate identity diagnostic, an agent checked every 17th v1 designation-positive
row starting at the 10th, after excluding the first misaligned cluster. Of 23 PDFs,
22 had determinate author sets. Exact set agreement rose from
9/22 before to 20/22 after.
The check ignores name order, case, punctuation, and spacing. The sample includes duplicate
PDFs and comes from the same development corpus.

Three separate source spot checks found one correct identity before and two after. In the
remaining case, the earlier build returned address text and the later build left the author
unresolved.

## Exact values

Exact text scoring normalizes case, diacritics, punctuation, and spacing. A different value counts
as one false positive and one false negative, and a missing value counts as one false negative.
Precision divides matches by values returned on assessed rows. Recall divides matches by
assessed rows. Exact values have no verified negative class, so specificity is undefined.
Unassessed is 847 minus assessed. Mean absolute error (MAE) uses returned count values only.
Page counts use independent `pdfinfo` results. Main figure and table counts use unique numbered
captions and exclude supplemental items.

| Field | Capture | Matched / missing / different | Assessed / unassessed | Returned | Precision | Recall | MAE |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Title | Before | 465 / 28 / 315 | 808 / 39 | 780 | 59.6% | 57.5% | N/A |
| Title | After | 473 / 28 / 307 | 808 / 39 | 780 | 60.6% | 58.5% | N/A |
| Journal | Before | 118 / 552 / 64 | 734 / 113 | 182 | 64.8% | 16.1% | N/A |
| Journal | After | 386 / 288 / 60 | 734 / 113 | 446 | 86.5% | 52.6% | N/A |
| Publication year | Before | 398 / 340 / 21 | 759 / 88 | 419 | 95.0% | 52.4% | N/A |
| Publication year | After | 584 / 159 / 16 | 759 / 88 | 600 | 97.3% | 76.9% | N/A |
| Article type | Before | 39 / 136 / 2 | 177 / 670 | 41 | 95.1% | 22.0% | N/A |
| Article type | After | 39 / 136 / 2 | 177 / 670 | 41 | 95.1% | 22.0% | N/A |
| PDF page count | Before | 847 / 0 / 0 | 847 / 0 | 847 | 100.0% | 100.0% | 0.00 |
| PDF page count | After | 847 / 0 / 0 | 847 / 0 | 847 | 100.0% | 100.0% | 0.00 |
| Main figure count | Before | 483 / 12 / 112 | 607 / 240 | 595 | 81.2% | 79.6% | 0.30 |
| Main figure count | After | 495 / 12 / 100 | 607 / 240 | 595 | 83.2% | 81.5% | 0.26 |
| Main table count | Before | 507 / 17 / 48 | 572 / 275 | 555 | 91.4% | 88.6% | 0.14 |
| Main table count | After | 513 / 17 / 42 | 572 / 275 | 555 | 92.4% | 89.7% | 0.11 |

The all-category article-type check is the primary measure. The benchmark also preserves the
evaluator's narrower cross-field type check, which assesses 51 PDFs in this run.

## Article type follow-up

After the publisher-label and reading prompt changes, we ran all 847 PDFs through the browser
again with the same v2 labels and evaluator. The original comparison above remains frozen.
Only article type predictions and their scores changed in the per-paper scoring output.

| Build | Assessed | Matched | Missing | Different | Precision | Recall |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| V2 after | 177 | 39 | 136 | 2 | 95.1% | 22.0% |
| Reading prompts | 177 | 83 | 94 | 0 | 100% | 46.9% |

All 83 explicit predictions on labeled PDFs matched the broad reference category. These
include 27 **Other** matches, which do not establish accuracy for individual subtypes.
The evaluator counts research candidates as missing. It excludes 670 PDFs without a
reference type. This development comparison does not measure preprint detection or the
accuracy of reading prompts.

The follow-up capture ran at `2026-12-11T20:43:46.490Z`. Use the new-build commands below
to repeat the comparison. The SHA-256 fingerprints identify the frozen inputs.

- Browser bundle `f1e3c727776a21a75a6a9a5964c356319887cff478a5492e1de5f5fa66d9fb35`
- Raw predictions `7c7fd2189248b488cfa6ca2fd38355c2882b7f532f04f712a2a6c459920f63b0`

## Main-section heading recall

Reviewers verified examples of main-section headings. The denominator is heading examples,
including multiple examples from a single paper. The scorer compares normalized heading text
regardless of page. Extra returned headings are outside this measure, so precision and
specificity are undefined.

| Capture | Verified headings | Matched / missing | Recall |
| --- | ---: | ---: | ---: |
| Before | 1624 | 1149 / 475 | 70.8% |
| After | 1624 | 1186 / 438 | 73.0% |

## Reproduce and compare

From the repository root, set `MANIFEST`, `PAGE_REFERENCE`, and `LABELS_V2` to the original
text manifest, independent page-reference JSON, and corrected label directory. Use the two frozen
prediction exports as `BEFORE_RAW` and `AFTER_RAW` and set `SCORES` to a local output
directory. Run both against the same evaluator revision.

```sh
node devel/evaluate_full_paper_corpus.mjs \
  "$MANIFEST" "$BEFORE_RAW" "$PAGE_REFERENCE" "$LABELS_V2" "$SCORES/v2_before"
node devel/evaluate_full_paper_corpus.mjs \
  "$MANIFEST" "$AFTER_RAW" "$PAGE_REFERENCE" "$LABELS_V2" "$SCORES/v2_after"
node devel/compare_full_corpus_benchmark.mjs \
  docs/active_plans/audits/paper_corpus_847/benchmark_luna_v2.json \
  "$SCORES/v2_after/summary.json" baseline
```

Use the same reference when scoring a future build.

```sh
mkdir -p "$SCORES"
./build_github_pages.sh
node devel/run_paper_corpus.mjs "$MANIFEST" "$SCORES/new_build.json"
node devel/evaluate_full_paper_corpus.mjs \
  "$MANIFEST" "$SCORES/new_build.json" "$PAGE_REFERENCE" "$LABELS_V2" "$SCORES/new_build"
node devel/compare_full_corpus_benchmark.mjs \
  docs/active_plans/audits/paper_corpus_847/benchmark_luna_v2.json \
  "$SCORES/new_build/summary.json" current
```

The comparator checks the manifest, ordered label fingerprint, result count, and metric schema.
It reports percentage-point changes in precision, recall, sensitivity, and specificity, along
with support for each metric. Each v2 export matched its own benchmark snapshot across all
47 defined measures. Rerun both frozen exports whenever scoring rules change.
