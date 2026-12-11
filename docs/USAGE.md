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
**Show details**. References have a separate count.

<!-- screenshots:begin (managed by screenshot-docs) -->
![Expanded Show details with Methods subsections and a caption list locating Figure 2 on PDF page 9](screenshots/paper_details.webp)
<!-- screenshots:end -->

The citation comes from the selected PDF. Check an uncertain title, journal, or year against the
article's first page before applying the assignment's date requirement. A preprint can have a
different year from its published version.

Figure and table values are estimates from captions in the main article. Values may read **Partial**
when a PDF has unreadable pages or a layout that does not yield reliable text. A detected author,
location, article type, or section heading is also a clue to check, not a replacement for reading.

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

## Publish the site

The app is available at [Paper Snapshot on GitHub Pages](https://vosslab.github.io/research-paper-analyzer/).
The repository includes the [deploy-pages.yml](../deploy-pages.yml) workflow template for maintainers.
