import type { PageReference, Section, TextLine } from "./paper_report.ts";

const METHODS =
  /^(?:methods?(?: summary)?|(?:materials?|patients?|subjects?)\s+(?:and|&)\s+methods|experimental methods|experimental(?:\s+[\p{L}\p{N}-]+){0,2}\s+procedures|procedures(?:\s+and\s+results)?|online methods|methodology)$/iu;
const RESULTS = /^results?(?:(?: and | & )(?:discussion|conclusions?))?$/i;
const REFERENCES = /^(references|bibliography|literature cited)$/i;
// These are document endmatter blocks, not sections students should compare in
// the main chart.  Match only their printed standalone headings: prose such as
// "Figure 1 shows ..." must remain inside its surrounding research section.
const AUXILIARY_SECTION =
  /^(?:(?:figures?|tables?)(?:\s+(?:and|&)\s+(?:figures?|tables?))?|(?:figure|table)?\s*(?:captions?|legends?)|supplement(?:ary|al)?(?:\s+(?:materials?|information|data))?(?:\s+for\s+online\s+only)?|supporting information|appendi(?:x|ces)(?:\s+[A-Z0-9]+)?)$/i;
const SUPPLEMENTARY_SECTION =
  /^(?:supplement(?:ary|al)?(?:\s+(?:materials?|information|data))?(?:\s+for\s+online\s+only)?|supporting information|appendi(?:x|ces)(?:\s+[A-Z0-9]+)?)$/i;
const SUPPLEMENT_LINK_NOTICE =
  /\b(?:can be found|(?:is|are) available)\b.*\b(?:online|with this article|at doi)\b/i;
const AFTER_REFERENCES =
  /^(?:acknowledg(e)?ments?|author contributions?|competing interests?|additional information|appendix(?: [A-Z0-9]+)?)[:.]?$/i;
const OTHER_SECTIONS =
  /^(abstract|summary|introduction|background|discussion(?: and (?:future work|conclusions?))?|conclusions?(?: and (?:outlook|perspectives))?|acknowledg(e)?ments?)$/i;
const NON_SECTION =
  /^(?:sections|contents|table of contents|key points|check for updates|review articles?|original articles?|research articles?|author contributions?|competing interests?|funding|conflicts? of interest|ethics statements?|(?:code|data) availability|supplement(?:ary|al) (?:materials?|information)|supporting information)$|^(?:(?:extended data )?(?:box|fig(?:ure)?\.?|table)\s+[\dS]|keywords?\s*:)/i;
const CONTENTS = /^(?:table of )?contents$/i;
const ISBN = /^ISBN(?:-1[03])?\s*:?\s*(?:97[89][ -]?)?(?:\d[ -]?){9}[\dX]\b/i;
const ABSTRACT_SUBHEAD = /^(?:background|objectives?|aims?|methods?|results?|conclusions?)$/i;

type Heading = {
  index: number;
  label: string;
  line: TextLine;
  named: boolean;
  references: boolean;
  auxiliary: boolean;
  runIn: boolean;
  level: number | undefined;
};

function splitNumber(text: string): { label: string; level: number | undefined } {
  const match = text.match(/^(\d+(?:\.\d+)*)(?:[.)])?\s+(.+)$/);
  if (match?.[1] !== undefined && match[2] !== undefined) {
    return { label: match[2], level: match[1].split(".").length };
  }
  return { label: text.replace(/^[IVXLC]+[.)]\s+/, ""), level: undefined };
}

export function isMethodsHeading(label: string): boolean {
  return METHODS.test(label);
}

export function isResultsHeading(label: string): boolean {
  return RESULTS.test(label);
}

export function countCharacters(lines: TextLine[]): number {
  return Array.from(lines.map((line) => line.text).join(" ")).length;
}

function isIsolatedNumber(line: TextLine): boolean {
  return /^\d+$/.test(line.text);
}

function isSupplementarySection(label: string): boolean {
  return SUPPLEMENTARY_SECTION.test(label);
}

function knownHeading(label: string): boolean {
  return (
    isMethodsHeading(label) ||
    isResultsHeading(label) ||
    REFERENCES.test(label) ||
    AUXILIARY_SECTION.test(label) ||
    OTHER_SECTIONS.test(label)
  );
}

function sameStyle(first: TextLine, second: TextLine): boolean {
  return (
    first.fontName === second.fontName &&
    Math.abs(first.size - second.size) <= Math.max(0.3, second.size * 0.04)
  );
}

function uppercase(label: string): boolean {
  return /\p{Lu}/u.test(label) && !/\p{Ll}/u.test(label);
}

function looksLikeHeading(label: string): boolean {
  return (
    label.length >= 4 &&
    label.length <= 140 &&
    label.split(" ").length <= 15 &&
    /^\p{Lu}[\p{L}\p{N}\p{M} ,:;()&/'\u2013\u2014\u2018\u2019\u201C\u201D.-]*$/u.test(label) &&
    !/[.,;:]$/.test(label)
  );
}

function isContinuation(first: TextLine, next: TextLine | undefined): next is TextLine {
  return (
    next !== undefined &&
    next.page === first.page &&
    Math.abs(next.x - first.x) <= (uppercase(first.text) && uppercase(next.text) ? 70 : 6) &&
    first.y > next.y &&
    first.y - next.y <= first.size * 1.35 &&
    sameStyle(first, next) &&
    !knownHeading(splitNumber(next.text).label)
  );
}

function isAuxiliaryProse(line: TextLine, previous: TextLine | undefined): boolean {
  return (
    line.text.endsWith(".") &&
    previous !== undefined &&
    previous.page === line.page &&
    !/[.!?:]$/.test(previous.text) &&
    sameStyle(previous, line) &&
    Math.abs(previous.x - line.x) <= 6 &&
    previous.y > line.y &&
    previous.y - line.y <= line.size * 1.35
  );
}

function headingBeforeContent(heading: Heading, lines: TextLine[]): boolean {
  const line = heading.line;
  const next = lines[heading.index + 1];
  const continuation = isContinuation(line, next);
  const after = continuation ? lines[heading.index + 2] : next;
  const preceding = lines[heading.index - 1];
  if (preceding !== undefined && isContinuation(preceding, line)) {
    return false;
  }
  const bottom = continuation ? next : line;
  return (
    after !== undefined &&
    after.page === bottom.page &&
    bottom.y - after.y > line.size * 0.6 &&
    bottom.y - after.y < line.size * 5 &&
    Math.abs(after.x - bottom.x) < 150 &&
    !sameStyle(line, after)
  );
}

function repeatedLabels(lines: TextLine[]): Set<string> {
  const firstLines = new Map<string, TextLine>();
  const repeated = new Set<string>();
  for (const line of lines) {
    const text = line.text.toLowerCase();
    const first = firstLines.get(text);
    if (first === undefined) {
      firstLines.set(text, line);
    } else if (first.page !== line.page && Math.abs(first.y - line.y) < 12) {
      repeated.add(text);
    }
  }
  return repeated;
}

function detectHeadingCandidates(lines: TextLine[], repeated: Set<string>): Heading[] {
  const headings: Heading[] = [];
  const firstPage = lines[0]?.page;
  const sidebar = lines.find((line) => line.page === firstPage && /^sections$/i.test(line.text));
  for (const [index, line] of lines.entries()) {
    if (sidebar !== undefined && line.page === sidebar.page && line.x >= sidebar.x - 8) {
      continue;
    }
    const runInAbstract = line.text.match(/^(ABSTRACT)(?:\s+|[.:]\s*)\p{Lu}/u);
    const runIn = line.text.match(/^([^.!?]{6,100})\. \p{Lu}/u);
    const prefix = runInAbstract?.[1] ?? runIn?.[1];
    const { label: rawLabel, level } = splitNumber(prefix ?? line.text);
    const label = rawLabel.replace(/[:.]$/, "");
    const named = knownHeading(label);
    const singularMethod = /^method$/i.test(label);
    const auxiliary = AUXILIARY_SECTION.test(label);
    const next = lines[index + 1];
    if (
      auxiliary &&
      (prefix !== undefined ||
        isAuxiliaryProse(line, lines[index - 1]) ||
        (isSupplementarySection(label) &&
          next?.page === line.page &&
          SUPPLEMENT_LINK_NOTICE.test(next.text)))
    ) {
      continue;
    }
    const inTableRow =
      line.fontName !== undefined &&
      next !== undefined &&
      next.page === line.page &&
      Math.abs(next.y - line.y) < 2 &&
      Math.abs(next.x - line.x) > line.size * 3 &&
      // In line-numbered manuscripts, the extractor can place the gutter number after the heading.
      (next.x > line.x || !/^\d+$/.test(next.text));
    const clearSingularMethod =
      !singularMethod ||
      (line.text === label &&
        headingBeforeContent(
          {
            index,
            label,
            line,
            named,
            references: false,
            auxiliary: false,
            runIn: false,
            level,
          },
          lines,
        ));
    if (
      named &&
      clearSingularMethod &&
      !inTableRow &&
      (!auxiliary || !repeated.has(line.text.toLowerCase()))
    ) {
      headings.push({
        index,
        label,
        line,
        named,
        references: REFERENCES.test(label),
        auxiliary,
        runIn: false,
        level,
      });
      continue;
    }
    if (
      !inTableRow &&
      !repeated.has(line.text.toLowerCase()) &&
      (!singularMethod || clearSingularMethod) &&
      !NON_SECTION.test(label) &&
      !/^box \d+$/i.test(lines[index - 1]?.text ?? "") &&
      looksLikeHeading(rawLabel)
    ) {
      headings.push({
        index,
        label,
        line,
        named,
        references: false,
        auxiliary: false,
        runIn: prefix !== undefined,
        level,
      });
    }
  }
  return headings;
}

function removeStructuredAbstractHeadings(headings: Heading[]): Heading[] {
  const abstract = headings.find((heading) => /^abstract$/i.test(heading.label));
  if (abstract === undefined) {
    return headings;
  }
  const namedAfterAbstract = headings.filter(
    (heading) => heading.named && heading.index > abstract.index,
  );
  const firstBody = namedAfterAbstract.findIndex(
    (heading) => heading.line.page !== abstract.line.page || !ABSTRACT_SUBHEAD.test(heading.label),
  );
  if (firstBody < 2) {
    return headings;
  }
  const first = namedAfterAbstract[0]?.label.toLowerCase();
  const next = namedAfterAbstract[1]?.label.toLowerCase();
  const body = namedAfterAbstract.slice(firstBody);
  const boundary = body[0];
  if (
    boundary === undefined ||
    boundary.label.toLowerCase() !== first ||
    first === next ||
    !body.slice(1).some((heading) => heading.label.toLowerCase() === next)
  ) {
    return headings;
  }
  return headings.filter(
    (heading) => heading.index <= abstract.index || heading.index >= boundary.index,
  );
}

function selectSectionBoundaries(
  headings: Heading[],
  lines: TextLine[],
  body: TextLine[],
): Heading[] {
  const anchors = headings.filter(
    (heading) =>
      heading.named && !heading.references && !heading.auxiliary && (heading.level ?? 1) === 1,
  );
  const firstAnchor = anchors[0];
  if (firstAnchor === undefined) {
    const references = headings.find((heading) => heading.references);
    return references === undefined
      ? []
      : headings.filter(
          (heading) =>
            heading.references || (heading.auxiliary && heading.index > references.index),
        );
  }
  const styles = anchors.filter(
    (anchor) =>
      !/^(abstract|summary|acknowledg(e)?ments?)$/i.test(anchor.label) &&
      distinctiveStyle(anchor.line, body),
  );
  const hasMethods = anchors.some((heading) => isMethodsHeading(heading.label));
  const result: Heading[] = [];
  const seen = new Set<string>();
  let foundReferences = false;
  for (const heading of headings) {
    if (heading.references && heading.index < firstAnchor.index) {
      continue;
    }
    if (foundReferences && !heading.auxiliary) {
      continue;
    }
    const parent = result[result.length - 1];
    if (
      parent?.auxiliary &&
      (!heading.named ||
        (isSupplementarySection(parent.label) && !heading.auxiliary && !heading.references))
    ) {
      continue;
    }
    const insideResearchSection =
      parent !== undefined &&
      (/^(abstract|summary)$/i.test(parent.label) ||
        isMethodsHeading(parent.label) ||
        (hasMethods && isResultsHeading(parent.label)));
    const numberedPeer = parent?.named === true && parent.level === 1 && heading.level === 1;
    const isTopLevel =
      (heading.level ?? 1) === 1 &&
      ((heading.named && (!heading.auxiliary || heading.index >= firstAnchor.index)) ||
        (!heading.runIn &&
          headingBeforeContent(heading, lines) &&
          (!insideResearchSection || numberedPeer) &&
          (heading.index >= firstAnchor.index || heading.line.page < firstAnchor.line.page) &&
          styles.some(
            (style) =>
              sameStyle(style.line, heading.line) &&
              (heading.level === 1 || uppercase(heading.label) === uppercase(style.label)),
          )));
    const label = heading.label.toLowerCase();
    if (isTopLevel && !seen.has(label)) {
      result.push(heading);
      seen.add(label);
    }
    if (isTopLevel && heading.references) {
      foundReferences = true;
    }
  }
  return result;
}

function findBookOutline(lines: TextLine[]): PageReference | undefined {
  const contents = lines.find((line) => CONTENTS.test(line.text));
  if (contents === undefined) {
    return undefined;
  }
  const publication = lines.find((line) => line.page <= contents.page && ISBN.test(line.text));
  return publication === undefined ? undefined : { label: contents.text, page: contents.page };
}

type NumberedEntry = {
  index: number;
  number: number;
  text: string;
};

function numberedEntry(lines: TextLine[], index: number): NumberedEntry | undefined {
  const line = lines[index];
  if (line === undefined) {
    return undefined;
  }
  const inline = line.text.match(/^(\d+)[.)]?\s+(.+)$/);
  if (inline?.[1] !== undefined && inline[2] !== undefined) {
    return { index, number: Number.parseInt(inline[1], 10), text: inline[2] };
  }
  if (!isIsolatedNumber(line)) {
    return undefined;
  }
  const next = lines[index + 1];
  if (next === undefined || next.page > line.page + 1 || next.text.length === 0) {
    return undefined;
  }
  return { index, number: Number.parseInt(line.text, 10), text: next.text };
}

function looksLikeCitation(value: string): boolean {
  return (
    /\b(?:18|19|20)\d{2}[a-z]?\b/i.test(value) ||
    /\b\p{Lu}[\p{L}'-]{2,},?\s+(?:(?:\p{Lu}\.)\s*){1,3}/u.test(value) ||
    /\b(?:(?:\p{Lu}\.)\s*){1,3}\p{Lu}[\p{L}'-]{2,}/u.test(value)
  );
}

function inferredReferenceHeading(lines: TextLine[], topLevel: Heading[]): Heading | undefined {
  const firstResearchHeading = topLevel.find(
    (heading) => !heading.references && !heading.auxiliary,
  );
  const afterIndex = firstResearchHeading?.index ?? -1;
  const firstAuxiliaryIndex = topLevel.find(
    (heading) => heading.auxiliary && heading.index > afterIndex,
  )?.index;
  const searchEnd = firstAuxiliaryIndex ?? lines.length;
  for (let index = afterIndex + 1; index < searchEnd; index += 1) {
    const first = numberedEntry(lines, index);
    if (first === undefined || first.number !== 1) {
      continue;
    }
    const entries = [first];
    for (
      let candidateIndex = index + 1;
      candidateIndex < Math.min(searchEnd, index + 40);
      candidateIndex += 1
    ) {
      const candidate = numberedEntry(lines, candidateIndex);
      if (candidate !== undefined && candidate.number === entries[entries.length - 1]!.number + 1) {
        entries.push(candidate);
        if (entries.length === 3) {
          break;
        }
      }
    }
    if (
      entries.length !== 3 ||
      entries.filter((entry) => looksLikeCitation(entry.text)).length < 2
    ) {
      continue;
    }
    const line = lines[index];
    if (line === undefined) {
      continue;
    }
    return {
      index,
      label: "References (inferred)",
      line,
      named: true,
      references: true,
      auxiliary: false,
      runIn: false,
      level: 1,
    };
  }
  return undefined;
}

function distinctiveStyle(line: TextLine, body: TextLine[]): boolean {
  return body.filter((candidate) => sameStyle(candidate, line)).length * 5 < body.length;
}

function withContinuation(heading: Heading, lines: TextLine[]): string {
  if (heading.named || heading.runIn) {
    return heading.label;
  }
  const next = lines[heading.index + 1];
  if (isContinuation(heading.line, next) && looksLikeHeading(`${heading.label} ${next.text}`)) {
    return `${heading.label} ${next.text}`;
  }
  return heading.label;
}

function captionOnlyPages(lines: TextLine[], topLevel: Heading[]): Set<number> {
  const sectionPages = new Set(topLevel.map((heading) => heading.line.page));
  const captionPages = new Set<number>();
  const charactersByPage = new Map<number, number>();
  const captionStart = /^(?:figure|fig\.?)\s*(?:\d+[A-Za-z]?|S\d+|extended data)\s*[.:|]/i;
  for (const line of lines) {
    charactersByPage.set(line.page, (charactersByPage.get(line.page) ?? 0) + line.text.length);
    if (!sectionPages.has(line.page) && captionStart.test(line.text)) {
      captionPages.add(line.page);
    }
  }
  for (const page of captionPages) {
    if ((charactersByPage.get(page) ?? 0) < 250) {
      captionPages.delete(page);
    }
  }
  return new Set(
    [...captionPages].filter((page) => captionPages.has(page - 1) || captionPages.has(page + 1)),
  );
}

function subsectionLabels(
  lines: TextLine[],
  headings: Heading[],
  parent: Heading,
  endIndex: number,
  omittedPages: Set<number>,
  body: TextLine[],
): Section["subsections"] {
  const subsections: Section["subsections"] = [];
  const seen = new Set<string>();
  const parentStyle = parent.line.fontName !== undefined && distinctiveStyle(parent.line, body);
  for (const heading of headings) {
    if (
      heading.index <= parent.index ||
      heading.index >= endIndex ||
      omittedPages.has(heading.line.page)
    ) {
      continue;
    }
    const hasHeadingStyle = parentStyle && heading.line.fontName === parent.line.fontName;
    if (
      !hasHeadingStyle ||
      (heading.runIn && !isMethodsHeading(parent.label)) ||
      (uppercase(heading.label) && (heading.level ?? 1) === 1)
    ) {
      continue;
    }
    if (!heading.runIn && !headingBeforeContent(heading, lines)) {
      continue;
    }
    const label = withContinuation(heading, lines);
    if (!seen.has(label.toLowerCase())) {
      subsections.push({ label, page: heading.line.page });
      seen.add(label.toLowerCase());
    }
  }
  return subsections;
}

export function findSections(lines: TextLine[]): {
  sections: Section[];
  references?: Section;
  auxiliarySections: Section[];
  supplementaryLineIndexes: Set<number>;
  bookOutline?: PageReference;
} {
  const repeated = repeatedLabels(lines);
  const headings = removeStructuredAbstractHeadings(detectHeadingCandidates(lines, repeated));
  // Review the whole outline before assigning character counts to any section.
  // An ISBN followed by a contents page describes a book's chapter structure.
  const bookOutline = findBookOutline(lines);
  if (bookOutline !== undefined) {
    return {
      sections: [],
      auxiliarySections: [],
      supplementaryLineIndexes: new Set(),
      bookOutline,
    };
  }
  const body = lines.filter((line) => line.text.length >= 38);
  const selectedTopLevel = selectSectionBoundaries(headings, lines, body);
  const hasPrintedReferences = selectedTopLevel.some((heading) => heading.references);
  const inferredReferences = hasPrintedReferences
    ? undefined
    : inferredReferenceHeading(lines, selectedTopLevel);
  const topLevel =
    inferredReferences === undefined
      ? selectedTopLevel
      : [...selectedTopLevel, inferredReferences].sort(
          (first, second) => first.index - second.index,
        );
  const omittedPages = captionOnlyPages(lines, topLevel);
  const sections: Section[] = [];
  const auxiliarySections: Section[] = [];
  const supplementaryLineIndexes = new Set<number>();
  let references: Section | undefined;
  for (const [index, heading] of topLevel.entries()) {
    const next = topLevel[index + 1];
    const afterReferences =
      heading.references || heading.auxiliary
        ? lines.findIndex(
            (line, lineIndex) => lineIndex > heading.index && AFTER_REFERENCES.test(line.text),
          )
        : -1;
    const endIndex = Math.min(
      next?.index ?? lines.length,
      afterReferences === -1 ? lines.length : afterReferences,
    );
    const content = lines
      .slice(heading.index, endIndex)
      .filter(
        (line) =>
          line === heading.line ||
          ((heading.auxiliary || !omittedPages.has(line.page)) &&
            !repeated.has(line.text.toLowerCase())),
      );
    const substantiveContent = content.filter((line) => !isIsolatedNumber(line));
    const section: Section = {
      heading: withContinuation(heading, lines),
      page: heading.line.page,
      endPage: substantiveContent[substantiveContent.length - 1]?.page ?? heading.line.page,
      characters: countCharacters(content),
      subsections:
        heading.references || heading.auxiliary || /^(abstract|summary)$/i.test(heading.label)
          ? []
          : subsectionLabels(lines, headings, heading, endIndex, omittedPages, body),
    };
    if (heading.references) {
      references = section;
    } else if (heading.auxiliary) {
      auxiliarySections.push(section);
      if (isSupplementarySection(heading.label)) {
        for (let lineIndex = heading.index; lineIndex < endIndex; lineIndex += 1) {
          supplementaryLineIndexes.add(lineIndex);
        }
      }
    } else {
      sections.push(section);
    }
  }
  return { sections, references, auxiliarySections, supplementaryLineIndexes };
}
