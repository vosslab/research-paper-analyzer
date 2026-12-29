# Manuscript and article types

Paper Snapshot assigns one **Article type** to each PDF. Open **Show details** to check the
printed wording and page when available. The type describes the publication format. A research
letter, for example, can report original experiments and still count as **Letter / correspondence**.

## Main classification choices

| Report label | Examples or evidence |
| --- | --- |
| Research article | Original article, original research, research paper, brief research report |
| Review | Review article, mini-review, systematic or scoping review, meta-analysis |
| Letter / correspondence | Research letter, letter to the editor, Letters to Nature, correspondence |
| Thesis / dissertation | A thesis or dissertation submission statement |
| Book | A book outline or an ISBN with publication details |

## Additional classification choices

These 21 labels replace **Other**. Each name in the right column is a separate report value.
They are lower priority. We use explicit labels and cover notices and set no accuracy target
for distinguishing these formats.

| Group | Report labels |
| --- | --- |
| Communications | Communication, Short communication, Brief communication, Rapid communication, Accelerated communication |
| Methods and reports | Technical note, Technical report, Technical advance, Methodology article, Short report, Study protocol |
| Editorial and educational formats | Editorial, Perspective, Primer, Commentary, Insight, Ways & Means |
| Other publication formats | Addendum, Meeting abstract |
| Parts of a larger work | Book chapter, Supplement |

A chapter cover notice takes precedence over the parent book's ISBN. A separate PDF headed
"Supplemental Data" counts as **Supplement**. A paper with supplementary pages can still be a
**Research article**.

The historical corpus benchmark groups these additional formats under **Other** so scores remain
comparable. Individual results retain the specific type.

## When evidence is limited

- **Research candidate** appears when the PDF has Methods and Results evidence and no stronger
  classification. The stored value is `Likely research article`. Check the journal's label before
  using the paper for an assignment.
- **Undetermined** means there was too little evidence to choose a type. A contents page alone
  is insufficient to identify a book.

**Preprint** is a separate version notice. A preprint can have any of the article types above.

The [report types](../src/paper_report.ts) define the stored choices. The
[classifier](../src/analyze_paper.ts) matches PDF evidence to those choices.
