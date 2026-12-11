# Research paper analyzer usage

## Analyze one PDF

1. Choose one readable research-paper PDF.
2. Select **Analyze PDF**.
3. Scan the citation, four summary values, and section chart.
4. Decide whether a figure or table looks worth understanding and whether the paper explains how
   the authors obtained those data.
5. Open **Show details** when you need caption pages, Methods headings, author notes, or evidence.

The app analyzes the selected file in the browser. It does not upload the PDF, its filename, or its
extracted text. A link to PubMed opens only after you choose it and contains a public DOI or PMID.

## Read the summary

The section bars use extracted character counts, so a longer bar indicates more extracted text in
that section. The chart preserves the paper's printed headings. References appear separately so
their length does not make the research sections look larger.

Figure and table values are estimates from captions in the main article. Values may read **Partial**
when a PDF has unreadable pages or a layout that does not yield reliable text. The journal value is
OpenAlex's dated two-year mean citedness. It provides journal context and does not decide whether a
paper fits the assignment.

## Maintain journal data

Refresh the committed catalog before a course offering:

```sh
node devel/refresh_journal_metrics.mjs
```

The refresh script records the OpenAlex snapshot date in the catalog. Re-run the focused journal
matching test and the normal project checks after refreshing.
