import type { PageReference, Section, TextLine } from "./paper_report.ts";

const METHODS =
  /^(?:methods?(?: summary| and results)?|(?:materials?|patients?|subjects?)\s+(?:and|&)\s+methods|(?:computational|numerical|reconstruction|simulation) methods|(?:theory and )?experimental(?:(?:\s+[\p{L}\p{N}-]+){0,2}\s+procedures?|\s+(?:methods?|techniques?|method and data analysis))?|procedures(?:\s+and\s+results)?|(?:online|star) methods|methodology(?: and implementation)?)$/iu;
const RESULTS = /^results?(?:(?: and | & )(?:discussion|conclusions?))?$/i;
const REFERENCES = /^(references|bibliography|literature cited)$/i;
// These are document endmatter blocks, not sections students should compare in
// the main chart.  Match only their printed standalone headings: prose such as
// "Figure 1 shows ..." must remain inside its surrounding research section.
const AUXILIARY_SECTION =
  /^(?:(?:figures?|tables?)(?:\s+(?:and|&)\s+(?:figures?|tables?))?|(?:figure|table)?\s*(?:captions?|legends?)|appendi(?:x|ces)(?:\s+[A-Z0-9]+)?)$/i;
const SUPPLEMENTARY_SECTION =
  /^(?:supplement(?:ary|al)?(?:\s+(?:materials?|information|data|text))?(?:\s+for(?:\s+online\s+only)?)?|supporting (?:information|text|online materials?(?: for)?)|figures and figure supplements|extended data)$/i;
const SUPPORTING_HEADINGS = [
  "Supporting Information",
  "Supporting Text",
  "Supporting Online Material",
  "Supporting Online Materials",
  "Supporting Online Material for",
  "Supporting Online Materials for",
];
const SUPPLEMENT_COVER =
  /^(supplement(?:ary|al) (?:materials?|information|data|text))(?: (?:associated with|for)\s+\S|:\s+\S)/i;
const SUPPLEMENT_ITEM =
  /^(?:extended data (?:fig(?:ure)?\.?|table) \d+|supplement(?:ary|al) (?:(?:fig(?:ure)?\.?|table) (?:S?\d+|[IVXLCDM]+)|materials? \d+)|(?:fig(?:ure)?\.?|table) S\d+|figure \d+\s*[\u2013\u2014-]\s*figure supplement \d+)\b/i;
const SUPPLEMENT_CONTENT_HEADING =
  /^(?:(?:supplement(?:ary|al)|SI|SOM) (?:experimental procedures|materials and methods|methods|figure legends|discussion|results|text)|this PDF file includes)\s*[:.]?$/i;
const SUPPLEMENT_LINK_NOTICE =
  /\b(?:(?:can|may) be found|(?:is|are) (?:available|provided))\b.{0,42}\b(?:(?:online|with this article|on (?:the )?web|(?:in|as) (?:a )?separate (?:file|PDF))\b|at\s+(?:doi\b|https?\s*:|www\.))|\brefer to (?:the )?web version\b|\bfound at\s*:?\s*(?:doi\b|https?\s*:)|\((?:\d+(?:\.\d+)?\s*[KMG]B\s+)?(?:PDF|TIF?F|DOCX?|XLSX?|CSV|ZIP|MOV|MP4|WMV)\)(?:[.\s]|$)/i;
const LINK_START = /^(?:https?\s*:\s*\/\s*\/|www\s*\.|doi\s*:\s*10\.|10\.\d+\/)/i;
const AFTER_REFERENCES =
  /^(?:acknowledg(e)?ments?|author contributions?|competing interests?|additional information|appendix(?: [A-Z0-9]+)?)[:.]?$/i;
const OTHER_SECTIONS =
  /^(abstract|summary|introduction|background|discussion(?: and (?:future work|conclusions?))?|conclusions?(?: and (?:outlook|perspectives))?|acknowledg(e)?ments?)$/i;
const NON_SECTION =
  /^(?:sections|contents|table of contents|key points|check for updates|review articles?|original articles?|research articles?|author contributions?|competing interests?|funding|conflicts? of interest|ethics statements?|(?:code|data) availability|supplement(?:ary|al) (?:materials?|information)|supporting information)$|^(?:(?:extended data )?(?:box|fig(?:ure)?\.?|table)\s+[\dS]|keywords?\s*:)/i;
const CONTENTS = /^(?:table of )?contents$/i;
export const ISBN = /^ISBN(?:-1[03])?\s*:?\s*(?:97[89][ -]?)?(?:\d[ -]?){9}[\dX]\b/i;
const ABSTRACT_SUBHEAD = /^(?:background|objectives?|aims?|methods?|results?|conclusions?)$/i;
const FRONT_ABSTRACT_SUBHEAD =
  /^(?:objective|aim|purpose|design|setting|participants|main outcome measures)s?$/i;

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
  return { label: text.replace(/^(?:[IVXLC]+|[A-Z])[.)]\s+/, ""), level: undefined };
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

export function isSupplementarySection(label: string): boolean {
  return SUPPLEMENTARY_SECTION.test(label);
}

function knownHeading(label: string): boolean {
  return (
    isMethodsHeading(label) ||
    isResultsHeading(label) ||
    REFERENCES.test(label) ||
    AUXILIARY_SECTION.test(label) ||
    isSupplementarySection(label) ||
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

function normalizedHeading(label: string): string {
  const standard = /^s/i.test(label)
    ? SUPPORTING_HEADINGS
    : ["Materials and Methods", "Methods", "Introduction", "Results", "Discussion"];
  if (standard !== SUPPORTING_HEADINGS && !/\b\p{L} \p{L} \p{L}\b/u.test(label)) {
    return label;
  }
  const compact = label.replace(/\s+/g, "").toLowerCase();
  const expanded = standard.find((heading) => heading.replace(/ /g, "").toLowerCase() === compact);
  if (expanded === undefined || expanded.toLowerCase() === label.toLowerCase()) {
    return label;
  }
  return uppercase(label) ? expanded.toUpperCase() : expanded;
}

function sameRowText(line: TextLine, neighbor: TextLine | undefined): boolean {
  return (
    neighbor?.page === line.page && Math.abs(neighbor.y - line.y) < 2 && !isIsolatedNumber(neighbor)
  );
}

function isMethodsSection(heading: Heading, lines: TextLine[], repeated: Set<string>): boolean {
  if (repeated.has(heading.line.text.toLowerCase())) {
    return false;
  }
  const { index, line } = heading;
  if (line.fontName === undefined && !/^method$/i.test(heading.label)) {
    return !heading.runIn && /^\p{Lu}/u.test(heading.label);
  }
  const previous = lines[index - 1];
  const next = lines[index + 1];
  if (sameRowText(line, previous) || sameRowText(line, next)) {
    return false;
  }
  const beforeGap =
    previous?.page === line.page && Math.abs(previous.x - line.x) < 30
      ? previous.y - line.y
      : Number.POSITIVE_INFINITY;
  if (
    previous !== undefined &&
    beforeGap > 0 &&
    beforeGap <= line.size * 1.45 &&
    sameStyle(previous, line)
  ) {
    return false;
  }
  const nearby = lines.slice(index + 1, index + 9);
  const inColumn = nearby.find(
    (candidate) =>
      candidate.page === line.page &&
      candidate.y < line.y &&
      Math.abs(candidate.x - line.x) < 35 &&
      !isIsolatedNumber(candidate),
  );
  const following = inColumn ?? nearby.find((candidate) => !isIsolatedNumber(candidate));
  if (following === undefined || knownHeading(splitNumber(following.text).label)) {
    return false;
  }
  if (heading.runIn) {
    return (
      inColumn !== undefined &&
      previous?.page === line.page &&
      !sameStyle(line, previous) &&
      !sameStyle(line, inColumn) &&
      beforeGap > line.size * 1.4 &&
      /^\p{Lu}/u.test(heading.label) &&
      !/^methods?$|^procedures$/i.test(heading.label)
    );
  }
  if (headingBeforeContent(heading, lines)) {
    return true;
  }
  return (
    following.page !== line.page ||
    (!sameStyle(line, following) && following.y < line.y) ||
    (following.y < line.y && beforeGap > line.size * 1.45 && /^\p{Lu}/u.test(heading.label))
  );
}

function supplementOpening(
  lines: TextLine[],
  index: number,
): { hasContent: boolean; isNotice: boolean; startIndex: number } {
  const title = lines[index]!;
  const previous = lines[index - 1];
  const opening = [];
  for (const line of lines.slice(index + 1, index + 40)) {
    if (line.page > title.page + 1 || AFTER_REFERENCES.test(line.text)) {
      break;
    }
    opening.push(line);
  }
  const first = opening
    .slice(0, 10)
    .find((line) => !isIsolatedNumber(line) && line.text.replace(/\P{L}/gu, "").length > 2);
  const description = opening
    .map((line) => line.text)
    .join(" ")
    .replace(/-\s+(?=\p{Ll})/gu, "");
  const firstParagraph = opening
    .filter((line) => line.page === (first?.page ?? title.page))
    .slice(0, 12)
    .map((line) => line.text)
    .join(" ")
    .replace(/-\s+(?=\p{Ll})/gu, "");
  // A top-of-page banner can appear after its caption in the PDF text order.
  const windowStart = Math.max(0, index - 35);
  const precedingCaption = lines
    .slice(windowStart, index)
    .findIndex(
      (line) =>
        line.page === title.page &&
        line.y < title.y &&
        Math.abs(line.x - title.x) < 35 &&
        SUPPLEMENT_ITEM.test(line.text),
    );
  const hasCaption =
    precedingCaption >= 0 || opening.some((line) => SUPPLEMENT_ITEM.test(line.text));
  const firstIsExternal =
    first?.page === title.page &&
    first.y < title.y &&
    Math.abs(first.x - title.x) < 35 &&
    LINK_START.test(first.text);
  const isNotice =
    SUPPLEMENT_LINK_NOTICE.test(firstParagraph) ||
    (opening.some((line) => SUPPLEMENT_ITEM.test(line.text) || /^file S\d+/i.test(line.text)) &&
      SUPPLEMENT_LINK_NOTICE.test(description)) ||
    firstIsExternal ||
    (previous?.page === title.page && /\b(?:can|may) be found at:\s*$/i.test(previous.text)) ||
    (!hasCaption &&
      opening.slice(0, 4).some((line) => LINK_START.test(line.text)) &&
      !opening.some((line) => SUPPLEMENT_CONTENT_HEADING.test(line.text)));
  const hasContent =
    hasCaption ||
    opening.some(
      (line) => line.text.length >= 18 && !LINK_START.test(line.text) && !isIsolatedNumber(line),
    );
  return {
    hasContent,
    isNotice,
    startIndex: precedingCaption < 0 ? index : windowStart + precedingCaption,
  };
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
    const printed = normalizedHeading(rawLabel.replace(/[:.]$/, ""));
    const cover =
      isSupplementarySection(printed) || line.page !== firstPage || index > 60
        ? undefined
        : line.text.match(SUPPLEMENT_COVER)?.[1];
    const label = cover ?? printed;
    const named = knownHeading(label);
    const supplement = isSupplementarySection(label);
    const auxiliary = supplement || AUXILIARY_SECTION.test(label);
    const next = lines[index + 1];
    const heading = {
      index,
      label,
      line,
      named,
      references: REFERENCES.test(label),
      auxiliary,
      runIn: prefix !== undefined,
      level,
    };
    if (supplement) {
      const { hasContent, isNotice, startIndex } = supplementOpening(lines, index);
      if (
        (prefix === undefined || cover !== undefined) &&
        !isAuxiliaryProse(line, lines[index - 1]) &&
        (cover === undefined || !SUPPLEMENT_LINK_NOTICE.test(line.text)) &&
        hasContent &&
        !isNotice
      ) {
        headings.push({ ...heading, index: startIndex, runIn: false });
      }
      continue;
    }
    if (auxiliary && (prefix !== undefined || isAuxiliaryProse(line, lines[index - 1]))) {
      continue;
    }
    const inTableRow =
      line.fontName !== undefined &&
      next !== undefined &&
      next.page === line.page &&
      Math.abs(next.y - line.y) < 2 &&
      Math.abs(next.x - line.x) > line.size * 3 &&
      // In line-numbered manuscripts, the extractor can place the gutter number after the heading.
      !isIsolatedNumber(next);
    if (isMethodsHeading(label) && (inTableRow || !isMethodsSection(heading, lines, repeated))) {
      continue;
    }
    if (named && !inTableRow && (!auxiliary || !repeated.has(line.text.toLowerCase()))) {
      headings.push({ ...heading, runIn: false });
      continue;
    }
    if (
      !inTableRow &&
      !repeated.has(line.text.toLowerCase()) &&
      !NON_SECTION.test(label) &&
      !/^box \d+$/i.test(lines[index - 1]?.text ?? "") &&
      looksLikeHeading(rawLabel)
    ) {
      headings.push(heading);
    }
  }
  return headings.sort((first, second) => first.index - second.index);
}

function removeStructuredAbstractHeadings(headings: Heading[]): Heading[] {
  const abstract = headings.find((heading) => /^abstract$/i.test(heading.label));
  const introduction = headings.find((heading) => /^introduction$/i.test(heading.label));
  if (abstract === undefined) {
    const objective = headings.find(
      (heading) => FRONT_ABSTRACT_SUBHEAD.test(heading.label) && !heading.runIn,
    );
    if (
      objective !== undefined &&
      introduction !== undefined &&
      objective.line.page === introduction.line.page &&
      objective.index < introduction.index
    ) {
      return headings.filter(
        (heading) =>
          heading.index <= objective.index ||
          heading.index >= introduction.index ||
          !ABSTRACT_SUBHEAD.test(heading.label),
      );
    }
    return headings;
  }
  const namedAfterAbstract = headings.filter(
    (heading) => heading.named && heading.index > abstract.index,
  );
  if (introduction !== undefined && introduction.index > abstract.index) {
    const opening = headings.filter(
      (heading) =>
        heading.index > abstract.index &&
        heading.index < introduction.index &&
        heading.line.page === abstract.line.page,
    );
    if (opening.filter((heading) => ABSTRACT_SUBHEAD.test(heading.label)).length >= 2) {
      return headings.filter(
        (heading) => heading.index <= abstract.index || heading.index >= introduction.index,
      );
    }
  }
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
  const cover = headings.find(
    (heading) =>
      isSupplementarySection(heading.label) &&
      (firstAnchor === undefined || heading.index < firstAnchor.index),
  );
  const firstReferences = headings.find((heading) => heading.references);
  if (
    cover !== undefined &&
    (firstReferences === undefined || cover.index < firstReferences.index)
  ) {
    return [cover];
  }
  if (firstAnchor === undefined) {
    return firstReferences === undefined
      ? []
      : headings.filter(
          (heading) =>
            heading.references || (heading.auxiliary && heading.index > firstReferences.index),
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
  let references: Heading | undefined;
  for (const heading of headings) {
    if (heading.references && heading.index < firstAnchor.index) {
      continue;
    }
    if (
      references !== undefined &&
      !heading.auxiliary &&
      !(
        isMethodsHeading(heading.label) &&
        heading.line.page > references.line.page &&
        (headingBeforeContent(heading, lines) || /^online methods$/i.test(heading.label))
      )
    ) {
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
      references = heading;
    }
  }
  return result;
}

function supplementCaptionHeading(lines: TextLine[], sections: Heading[]): Heading | undefined {
  if (sections.some((heading) => isSupplementarySection(heading.label))) {
    return undefined;
  }
  const lastSection = sections[sections.length - 1];
  const captions = new Map<string, { index: number; line: TextLine }>();
  for (let index = (lastSection?.index ?? -1) + 1; index < lines.length; index += 1) {
    const line = lines[index]!;
    if (lastSection !== undefined && line.page <= lastSection.line.page) {
      continue;
    }
    const item = line.text.match(SUPPLEMENT_ITEM)?.[0];
    if (
      item !== undefined &&
      !captions.has(item.toLowerCase()) &&
      (lastSection === undefined ||
        (lastSection.references && /^\s*[.:|]|^\s*$/.test(line.text.slice(item.length))) ||
        /^extended data (?:figure|table) \d+\s*\|/i.test(line.text))
    ) {
      captions.set(item.toLowerCase(), { index, line });
    }
  }
  const first = captions.values().next().value;
  if (
    first === undefined ||
    ![...captions.values()].some(({ line }) => line.page > first.line.page)
  ) {
    return undefined;
  }
  const label = /^extended data/i.test(first.line.text)
    ? "Extended Data"
    : "Supplementary Material";
  return {
    ...first,
    label,
    named: true,
    references: false,
    auxiliary: true,
    runIn: false,
    level: 1,
  };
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
  const captionSupplement = supplementCaptionHeading(lines, topLevel);
  if (captionSupplement !== undefined) {
    topLevel.push(captionSupplement);
  }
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
      if (isSupplementarySection(heading.label) || /^appendi(?:x|ces)\b/i.test(heading.label)) {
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
