# Paper snapshot

Paper snapshot helps BIOL 301 students choose a paper to read. It shows the citation, article type,
section sizes, and figure and table counts at a glance. The PDF stays in the browser.

[Open Paper Snapshot on GitHub Pages](https://vosslab.github.io/research-paper-analyzer/).

## See a paper at a glance

See [Manuscript and article types](docs/ARTICLE_TYPES.md) for every classification and what
**Research candidate** means.

The section chart shows where each section starts in the PDF and how much text it contains.
The reading prompt suggests a question to ask about a figure, table, or claim. Open
**Show details** to find caption pages and subsection headings. In Huang and colleagues'
preprint, Figure 2 is on PDF page 9 and Methods starts on page 33.
[Huang and colleagues' 2022 bioRxiv preprint](https://doi.org/10.1101/2022.12.15.520488).

<!-- screenshots:begin (managed by screenshot-docs) -->
![Paper Snapshot showing the Huang preprint citation, six detected figures, and five section bars](docs/screenshots/paper_summary.webp)
<!-- screenshots:end -->

## Quick start

From this repository, use Node.js with npm and Python 3 to start the preview.

```bash
source source_me.sh && ./run_web_server.sh
```

Open `http://localhost` with the port printed by the server. Choose a selectable-text PDF and select
**Analyze PDF**. Scan the summary for a figure or table you want to understand, then use the
PDF and **Show details** to find how the authors got those data.

The summary can leave citation fields or headings unresolved. Check them against the PDF
before using the publication year or counts for the assignment. Image-only scans need a
text-readable copy.

Use **Theme** to follow your device setting (**System**) or choose **Light** or **Dark**.
The browser remembers your choice when local storage is available.

## Corpus confusion matrix

We tested Paper Snapshot on 847 PDFs used during development. Each row measures whether the
app detected a feature. We scored only PDFs with a known reference label for that feature
and counted missing app results as negative.

| Feature | PDFs scored | TP | FP | FN | TN | Precision | Recall | Specificity |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Main figures | 607 | 574 | 1 | 14 | 18 | 99.8% | 97.6% | 94.7% |
| Main tables | 572 | 292 | 21 | 4 | 255 | 93.3% | 98.6% | 92.4% |
| Methods heading | 676 | 303 | 78 | 34 | 261 | 79.5% | 89.9% | 77.0% |
| References | 695 | 621 | 1 | 68 | 5 | 99.8% | 90.1% | 83.3% |
| Corresponding author | 682 | 333 | 19 | 87 | 243 | 94.6% | 79.3% | 92.7% |
| Appended supplement | 748 | 10 | 0 | 0 | 738 | 100% | 100% | 100% |

TP and FP are true and false positives. FN and TN are false and true negatives.
Recall is also called sensitivity.

Exact figure counts matched in 495 of 607 PDFs and exact table counts in 513 of 572.
The corresponding-author row checks whether the app returned a name. The
[full benchmark](docs/active_plans/audits/paper_corpus_847/corrected_metrics.md)
reports name accuracy separately.

Only 10 PDFs had confirmed appended supplements. Five helped tune the detector, and
17 additional supplement flags remain unverified.

In the [article type follow-up](docs/active_plans/audits/paper_corpus_847/corrected_metrics.md#article-type-follow-up),
the app matched 83 of 177 labeled papers (46.9%), up from 39 (22.0%). The other 94 had
no explicit prediction. The benchmark groups many specialized formats under **Other**.

## Documentation

- [docs/USAGE.md](docs/USAGE.md) explains the summary, journal metric, and optional PubMed check.
- [docs/active_plans/active/research_paper_analyzer.md](docs/active_plans/active/research_paper_analyzer.md)
  describes the assignment goals, app design, and pilot checks.
- [docs/CHANGELOG.md](docs/CHANGELOG.md) records changes and verification.

## License

Source code: [LICENSE.LGPL-3.0](LICENSE.LGPL-3.0).
