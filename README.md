# Paper snapshot

Paper snapshot helps BIOL 301 students choose a paper to read. It turns a research PDF into a
compact view of its citation, section sizes, figures, and tables. The PDF stays in the browser.

[Open Paper Snapshot on GitHub Pages](https://vosslab.github.io/research-paper-analyzer/).

## See a paper at a glance

The section chart shows how much extracted text falls under each main heading. Open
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

## Documentation

- [docs/USAGE.md](docs/USAGE.md) explains the summary, journal metric, and optional PubMed check.
- [docs/active_plans/active/research_paper_analyzer.md](docs/active_plans/active/research_paper_analyzer.md)
  describes the assignment goals, app design, and pilot checks.
- [docs/CHANGELOG.md](docs/CHANGELOG.md) records changes and verification.

## License

Source code: [LICENSE.LGPL-3.0](LICENSE.LGPL-3.0).
