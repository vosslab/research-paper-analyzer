import { journalByIssns, journalByTitle, normalizeJournalTitle } from "./journal_metrics.js";
import type { JournalMetricCatalog } from "./journal_metrics.js";
import type { DocumentMetadata, TextLine } from "./paper_report.js";

export type PaperCitation = {
  title?: string;
  journal?: string;
  year?: number;
};

const MONTH_NAME =
  "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const TITLE_BOILERPLATE =
  /^(?:see discussions, stats, and author profiles\b|researchgate(?: publication)?$|doi\s*:|pii\s*:|https?:|article in\b|citations?$|reads?$|abstract$|keywords?:?$)|\.(?:docx?|vp|pdf|indd|tex)$|\bdoi\s*:?\s*10\.\d{4,9}\//i;
const JOURNAL_WORD =
  /\b(?:journals?|research|sciences?|medicine|biology|letters|reviews?|proceedings|bulletin|annals|archives|cell|nature|frontiers)\b|^(?:j\.|proc\.|front\.|annu\. rev\.)\s/i;
const GENERIC_MASTHEAD = /^(?:press|journal|annual reviews)$|\bpublishing group$/i;
const VOLUME = /\b(?:volume|vol\.?|issue|no\.?|number)\s*\d+\b/i;
const REFERENCES_HEADING =
  /^(?:\d+[.)]?\s+)?(?:references(?: and notes)?|bibliography|literature cited)[.:]?$/i;
const PRINTED_PAGE_NUMBER = /^(\d{1,5})(?: \1)?$/;
const HASH_COPYRIGHT = /^#\s*(19\d{2}|20\d{2})\s+\p{L}/u;
const RIGHTS_NOTICE = /^all rights(?: of reproduction in any form)? reserved\b/i;
const JOURNAL_CITATION_FORMATS = [
  /^(.+?)\s*,?\s+\d{1,4}:\s*\d+(?:\s*[-\u2013]\s*\d+)?\s*,\s*(19\d{2}|20\d{2})\b/,
  /^(.+?)\s+\((19\d{2}|20\d{2})\)\.?\s+\d+[,:]/,
  /^(.+?)\s+(19\d{2}|20\d{2})[.:;]\s*\d{1,4}:\s*\d+/,
  /^(.+?)\s+\d{1,4},\s*\d+[-\u2013]\d+\s+(?:published by\s+[^\d]+)?\(?(19\d{2}|20\d{2})\b/i,
  /^(.+?)\s+\d{1,4}(?:\s*\(\d{1,3}\))?[:,]\s*\d+(?:\s*[-\u2013]\s*\d+)?\s+\((19\d{2}|20\d{2})\)/,
];
const LABELED_DATE = new RegExp(
  `^(?:(?:first )?published(?:\\s+(?:online|ahead of print))?|available online|epub|publication date|date of publication|(?:this version )?posted)\\s*[:,-]?\\s*(?:on\\s+)?(?:(?:\\d{1,2}\\s+)?(?:${MONTH_NAME})\\.?\\s+(?:\\d{1,2},?\\s+)?)?(19\\d{2}|20\\d{2})\\b|^article in\\b.*?\\b(19\\d{2}|20\\d{2})\\b`,
  "i",
);
const DATED_VOLUME = new RegExp(
  `^(?:${MONTH_NAME})\\s+(?:19\\d{2}|20\\d{2})\\b.*\\bvol\\.?\\s*\\d`,
  "i",
);
const NON_ISSUE_DATE =
  /(?:\b(?:received|accepted|revised|published online|published ahead of print|available online|first published|epub|copyright)\b|\u00a9)/i;
const ONLINE_DATE =
  /^(?:first published\b|published\s+(?:online|ahead of print)\b|available online\b|epub\b|(?:this version )?posted\b)/i;
const COPYRIGHT_YEAR = /(?:\bcopyright\b|\u00a9).{0,70}?\b(19\d{2}|20\d{2})\b/i;
const CATALOG_TRAILER = /[\s,;:\u00b7|]+(?=(?:volume|vol\.?|issue|no\.?|number)\s*\d|\(?\d)/gi;
const YEAR_FIRST =
  /^\(?(19\d{2}|20\d{2})\b\)?(?=$|[.,;:|\s]*$|[.,;:|\s]+(?:\d|vol\.?\s*\d|volume\s*\d))/i;
const VOLUME_YEAR = /^\d{1,4}\s*\((19\d{2}|20\d{2})\)/;
const NUMBER_YEAR = /^\d{1,4}\s+(19\d{2}|20\d{2})\b[.,\s]*$/;
const ISSUE_AND_PAGES = /^\d{1,4}(?:\s*\(\d{1,4}\))?\s*[,;:]\s*(?:[a-z]?\d+)\b/i;
const PARENTHESIZED_YEAR = /\((19\d{2}|20\d{2})\)/;
const TRAILING_CITATION_YEAR = /,\s*(19\d{2}|20\d{2})\b/;

type JournalEvidence = { journal: string; year?: number };
type CitationOpening = { opening: TextLine[]; edges: TextLine[]; mastheadLines: TextLine[] };

function normalizedText(value: string): string {
  return value.normalize("NFC").replace(/\s+/g, " ").trim();
}

function openingLines(lines: TextLine[]): TextLine[] {
  const firstPage = lines[0]?.page ?? 1;
  return lines
    .filter((line) => line.page <= firstPage + 2)
    .map((line) => ({ ...line, text: normalizedText(line.text) }));
}

function pageEdges(opening: TextLine[]): TextLine[] {
  const firstPage = opening[0]?.page ?? 1;
  return [firstPage, firstPage + 1].flatMap((page) => {
    const lines = opening
      .filter((line) => line.page === page)
      .sort((first, second) => second.y - first.y || first.x - second.x);
    return [...lines.slice(0, 8), ...lines.slice(Math.max(8, lines.length - 5))];
  });
}

function citationOpening(opening: TextLine[], lines: TextLine[]): CitationOpening {
  const edges = pageEdges(opening);
  const boundary = opening.findIndex(
    (line) =>
      REFERENCES_HEADING.test(line.text) &&
      !opening.some(
        (other) =>
          other.page === line.page &&
          other.x > line.x &&
          Math.abs(other.y - line.y) < 2 &&
          PRINTED_PAGE_NUMBER.test(other.text),
      ),
  );
  const references = opening[boundary];
  if (references === undefined) {
    return { opening, edges, mastheadLines: lines };
  }

  const beforeReferences = opening.slice(0, boundary);
  const frontLines = beforeReferences.filter((line) => line.page === references.page);
  const frontTop = Math.max(references.y, ...frontLines.map((line) => line.y));
  const eligible = new Set(beforeReferences);
  for (const line of edges) {
    if (line.page < references.page || line === references) continue;
    // PDF reading order may put a running header after the bibliography.
    if (line.page === references.page && line.y > frontTop) {
      eligible.add(line);
      continue;
    }
    const page = opening.filter((other) => other.page === line.page);
    const sameRow = page.filter((other) => Math.abs(other.y - line.y) < 2);
    const atTop = page.every((other) => other.y < line.y + 2);
    const atBottom = page.every((other) => other.y > line.y - 2);
    const pageNumber = sameRow.some(
      (other) => other !== line && PRINTED_PAGE_NUMBER.test(other.text),
    );
    // An aligned folio identifies a printed margin on pages that also contain references.
    if ((atTop || atBottom) && pageNumber) {
      eligible.add(line);
      continue;
    }
    if (/^(?:copyright\b|\u00a9)/i.test(line.text) || HASH_COPYRIGHT.test(line.text)) {
      const rights = page.find(
        (other) => Math.abs(other.y - line.y) < 30 && RIGHTS_NOTICE.test(other.text),
      );
      if (rights !== undefined) {
        eligible.add(line);
        eligible.add(rights);
      }
    }
  }
  const eligibleOpening = opening.filter((line) => eligible.has(line));
  return {
    opening: eligibleOpening,
    edges: edges.filter((line) => eligible.has(line)),
    mastheadLines: eligibleOpening,
  };
}

function isTitleCandidate(value: string): boolean {
  const words = value.split(/\s+/);
  return (
    value.length >= 12 &&
    value.length <= 220 &&
    words.length >= 2 &&
    !TITLE_BOILERPLATE.test(value) &&
    !/\b(?:volume|vol\.?|issue|no\.?|number)\s*\d/i.test(value) &&
    !/[.!?]$/.test(value) &&
    !/^\S+\s+[\d.\u2013-]+$/.test(value) &&
    !/^\d+(?:[.,]\d+)*$/.test(value) &&
    !/^[\d\W_]+$/.test(value)
  );
}

function isAuthorLine(value: string): boolean {
  return /\bet al\.(?:\s|$)|^(?:department|faculty|school) of\b|^university of\b|\S+@\S+/i.test(
    value,
  );
}

function titleScore(line: TextLine): number {
  if (!isTitleCandidate(line.text) || isAuthorLine(line.text)) {
    return Number.NEGATIVE_INFINITY;
  }
  const words = line.text.split(/\s+/).length;
  const punctuationPenalty = (line.text.match(/[,:;]/g) ?? []).length * 2;
  const pagePenalty = (line.page - 1) * 4;
  const openingPosition = Math.max(line.y, 0) * 0.08;
  return line.size * 10 + Math.min(words, 18) + openingPosition - punctuationPenalty - pagePenalty;
}

function usableMetadataTitle(title: string | undefined): string | undefined {
  if (title === undefined) {
    return undefined;
  }
  const normalized = normalizedText(title);
  return isTitleCandidate(normalized) ? normalized : undefined;
}

function findTitle(
  opening: TextLine[],
  metadata: DocumentMetadata,
  journal: string | undefined,
): string | undefined {
  const metadataTitle = usableMetadataTitle(metadata.title);
  const abstractIndex = opening.findIndex((line) => /^abstract(?:$|[:.])/i.test(line.text));
  const titleLines = abstractIndex === -1 ? opening : opening.slice(0, abstractIndex);
  const linesOnPage = new Map<number, number>();
  const candidates: TextLine[] = [];
  for (const [index, line] of titleLines.entries()) {
    const linesBefore = linesOnPage.get(line.page) ?? 0;
    linesOnPage.set(line.page, linesBefore + 1);
    const isJournal = journal !== undefined && line.text.toLowerCase() === journal.toLowerCase();
    const hasClearTitleStyle = line.text.split(/\s+/).length >= 4 || line.size >= 14;
    if (linesBefore >= 15 || !isTitleCandidate(line.text) || isJournal || !hasClearTitleStyle) {
      continue;
    }
    candidates.push(line);
    const nextLine = titleLines[index + 1];
    if (
      nextLine !== undefined &&
      nextLine.page === line.page &&
      Math.abs(nextLine.size - line.size) < 1 &&
      nextLine.text.length >= 2 &&
      !TITLE_BOILERPLATE.test(nextLine.text) &&
      !/[.!?]$/.test(nextLine.text) &&
      isTitleCandidate(`${line.text} ${nextLine.text}`)
    ) {
      candidates.push({ ...line, text: `${line.text} ${nextLine.text}` });
    }
  }
  const bestExtracted = candidates
    .filter((candidate) => Number.isFinite(titleScore(candidate)))
    .sort((first, second) => titleScore(second) - titleScore(first))[0];
  if (metadataTitle !== undefined && metadataTitle.toLowerCase() !== journal?.toLowerCase()) {
    return metadataTitle;
  }
  return bestExtracted?.text;
}

function cleanJournal(value: string): string | undefined {
  const preprintMasthead = /^[A-Za-z][\w.-]*(?: [A-Za-z][\w.-]*)? preprint$/i.test(value);
  const cleaned = value
    .replace(/^\S+ et al\.\s+/i, "")
    .replace(/\s+(?:volume|vol\.?|issue|no\.?|number)\s*\d.*$/i, "")
    .replace(/\s+preprint$/i, "")
    .replace(/[|,;:\s]+$/, "")
    .trim();
  if (
    cleaned.length < 3 ||
    cleaned.length > 100 ||
    /[!?]$/.test(cleaned) ||
    (cleaned.endsWith(".") && !/\b[A-Za-z]{1,5}\.$/.test(cleaned)) ||
    !/^[A-Za-z][A-Za-z .:&'\u2019-]+$/.test(cleaned) ||
    (!preprintMasthead && !/^[A-Z]/.test(cleaned)) ||
    GENERIC_MASTHEAD.test(cleaned) ||
    (!preprintMasthead && !JOURNAL_WORD.test(cleaned))
  ) {
    return undefined;
  }
  if (
    /^(?:type|article type|mini review|review article|original article|source)\b/i.test(cleaned)
  ) {
    return undefined;
  }
  return cleaned;
}

function journalCitation(text: string): JournalEvidence | undefined {
  for (const format of JOURNAL_CITATION_FORMATS) {
    const match = text.match(format);
    const journal = cleanJournal(match?.[1] ?? "");
    if (journal !== undefined && match?.[2] !== undefined) {
      return { journal, year: Number.parseInt(match[2], 10) };
    }
  }
  return undefined;
}

function issueYearInHeader(text: string): number | undefined {
  for (const format of JOURNAL_CITATION_FORMATS) {
    const match = text.match(format);
    const prefix = match?.[1];
    const year = match?.[2];
    if (
      prefix !== undefined &&
      year !== undefined &&
      /^[\p{L}][\p{L} .:&,'\u2019-]{2,85}$/u.test(prefix) &&
      !isAuthorLine(prefix)
    ) {
      return Number(year);
    }
  }
  return undefined;
}

function volumeYear(text: string): number | undefined {
  const issueText = text.split(NON_ISSUE_DATE)[0] ?? "";
  if (!VOLUME.test(issueText)) {
    return undefined;
  }
  // Volume and issue numbers can themselves look like years.
  const dates = issueText.replace(
    /\b(?:volume|vol\.?|issue|no\.?|number|pp?\.)\s*\d+(?:\s*[-\u2013]\s*\d+)?\b/gi,
    "",
  );
  const withoutPageRanges = dates.replace(/\b\d+\s*[-\u2013]\s*\d+\b/g, "");
  const match = withoutPageRanges.match(/\b(19\d{2}|20\d{2})\b/);
  return match?.[1] === undefined ? undefined : Number(match[1]);
}

function journalTrailer(text: string): { year?: number } | undefined {
  const issueText = text.split(NON_ISSUE_DATE)[0]?.trim() ?? "";
  const year =
    issueText.match(YEAR_FIRST)?.[1] ??
    issueText.match(VOLUME_YEAR)?.[1] ??
    issueText.match(NUMBER_YEAR)?.[1];
  if (year !== undefined) {
    return { year: Number(year) };
  }
  const issueAndPages = issueText.match(ISSUE_AND_PAGES)?.[0];
  if (issueAndPages !== undefined) {
    const remainder = issueText.slice(issueAndPages.length);
    const pageYear =
      remainder.match(PARENTHESIZED_YEAR)?.[1] ?? remainder.match(TRAILING_CITATION_YEAR)?.[1];
    return { year: pageYear === undefined ? undefined : Number(pageYear) };
  }
  if (issueText.search(VOLUME) === 0) {
    return { year: volumeYear(issueText) };
  }
  return undefined;
}

function catalogCitation(
  edges: TextLine[],
  opening: TextLine[],
  catalog: JournalMetricCatalog,
  issns: string[],
): JournalEvidence | undefined {
  const issnMatch = issns.length > 0 ? journalByIssns(catalog, issns) : undefined;
  const candidates = new Map<string, JournalEvidence>();
  const coverPages = new Set(
    opening
      .filter((line) => /^see discussions, stats, and author profiles\b/i.test(line.text))
      .map((line) => line.page),
  );
  for (const line of edges) {
    if (coverPages.has(line.page)) {
      continue;
    }
    const text = line.text.replace(/^\d+\s+/, "").replace(/^\S+ et al\s*\.\s+/i, "");
    for (const marker of text.matchAll(CATALOG_TRAILER)) {
      const journal = text.slice(0, marker.index);
      const trailer = journalTrailer(text.slice(marker.index + marker[0].length));
      if (
        trailer === undefined ||
        (journal.match(/\p{L}/gu)?.length ?? 0) < 3 ||
        isAuthorLine(journal)
      ) {
        continue;
      }
      const record = journalByTitle(catalog, journal);
      if (record === undefined || (issnMatch !== undefined && record.id !== issnMatch.id)) {
        continue;
      }
      if (candidates.get(record.id)?.year === undefined) {
        candidates.set(record.id, { journal, year: trailer.year });
      }
    }
  }
  if (issnMatch !== undefined) {
    return candidates.get(issnMatch.id) ?? { journal: normalizedText(issnMatch.title) };
  }
  // A unique catalog title is insufficient when several venues appear in citation positions.
  return candidates.size === 1 ? candidates.values().next().value : undefined;
}

function findRepeatedMastheadJournal(lines: TextLine[]): string | undefined {
  const candidates = new Map<string, TextLine[]>();
  for (const line of lines) {
    const text = normalizedText(line.text);
    const journal = cleanJournal(text);
    if (journal === undefined) {
      continue;
    }
    const matches = candidates.get(journal) ?? [];
    matches.push({ ...line, text });
    candidates.set(journal, matches);
  }
  for (const [journal, matches] of candidates) {
    const pages = new Set(matches.map((line) => line.page));
    const positions = matches.map((line) => line.y);
    const isOpeningMasthead = pages.has(1) || pages.has(2);
    if (
      pages.size >= 3 &&
      Math.max(...positions) - Math.min(...positions) < 30 &&
      isOpeningMasthead
    ) {
      return journal;
    }
  }
  return undefined;
}

function findJournal(lines: TextLine[], opening: TextLine[]): string | undefined {
  const mastheadJournal = findRepeatedMastheadJournal(lines);
  if (mastheadJournal !== undefined) {
    return mastheadJournal;
  }
  for (const line of opening) {
    const withoutPageNumber = line.text.replace(/^\d+\s+/, "");
    const articleIn = line.text.match(/^article in\s+(.+?)(?:\s+[\u00B7|]|$)/i)?.[1];
    const datedVolume = withoutPageNumber.match(
      /^(.+?)\s+(?:volume|vol\.?|issue|no\.?|number)\s*\d/i,
    )?.[1];
    const beforeDoi = withoutPageNumber.match(/^(.+?)\s+(?:https?:\/\/doi\.org|doi\b)/i)?.[1];
    if (
      articleIn !== undefined &&
      /^[A-Z][A-Za-z .:&'\u2019-]{2,80}$/.test(articleIn) &&
      !GENERIC_MASTHEAD.test(articleIn)
    ) {
      return articleIn;
    }
    for (const candidate of [datedVolume, beforeDoi]) {
      if (candidate === undefined) {
        continue;
      }
      const journal = cleanJournal(candidate);
      if (journal !== undefined) {
        return journal;
      }
    }
    const citation = journalCitation(withoutPageNumber);
    if (citation !== undefined) {
      return citation.journal;
    }
  }
  for (const [index, line] of opening.entries()) {
    const nextLine = opening[index + 1];
    if (
      nextLine !== undefined &&
      nextLine.page === line.page &&
      Math.abs(nextLine.y - line.y) < 30 &&
      DATED_VOLUME.test(nextLine.text) &&
      !GENERIC_MASTHEAD.test(line.text) &&
      /^[A-Z][A-Za-z .:&'\u2019-]{2,80}$/.test(line.text)
    ) {
      return line.text;
    }
  }
  return undefined;
}

function findYear(
  opening: TextLine[],
  edges: TextLine[],
  journal: string | undefined,
): number | undefined {
  const journalKey = journal === undefined ? undefined : normalizeJournalTitle(journal);
  for (const line of opening) {
    const citation = journalCitation(line.text.replace(/^\d+\s+/, ""));
    if (
      citation?.year !== undefined &&
      (journalKey === undefined || normalizeJournalTitle(citation.journal) === journalKey)
    ) {
      return citation.year;
    }
  }
  const edgeLines = new Set(edges);
  const firstPage = opening[0]?.page;
  for (const line of opening) {
    const text = line.text.replace(/^\d{1,3}\s+/, "");
    const volumeIndex = text.search(VOLUME);
    if (volumeIndex === -1) continue;
    const venue = normalizeJournalTitle(
      text.slice(0, volumeIndex).replace(/^(?:www\.|https?:\/\/)\S+\s*/i, ""),
    );
    const frontMatter =
      edgeLines.has(line) &&
      (line.page === firstPage ||
        journalKey === undefined ||
        volumeIndex === 0 ||
        DATED_VOLUME.test(text));
    if (venue !== journalKey && !frontMatter) {
      continue;
    }
    const year = volumeYear(text);
    if (year !== undefined) {
      return year;
    }
  }
  if (journal === undefined) {
    for (const line of edges) {
      if (line.page === firstPage) {
        const issueYear = issueYearInHeader(line.text.replace(/^\d+\s+/, ""));
        if (issueYear !== undefined) {
          return issueYear;
        }
      }
    }
  }
  let onlineYear: number | undefined;
  for (const line of opening) {
    const match = line.text.match(LABELED_DATE);
    const year = match?.[1] ?? match?.[2];
    if (year !== undefined) {
      if (!ONLINE_DATE.test(line.text)) {
        return Number(year);
      }
      onlineYear ??= Number(year);
    }
  }
  if (onlineYear !== undefined) {
    return onlineYear;
  }
  for (const line of opening) {
    const match = line.text.match(COPYRIGHT_YEAR);
    if (match?.[1] !== undefined) {
      return Number.parseInt(match[1], 10);
    }
  }
  for (const line of edges) {
    const year = line.text.match(HASH_COPYRIGHT)?.[1];
    // Some PDF fonts extract the copyright glyph as a hash. Require the accompanying rights line.
    if (
      year !== undefined &&
      edges.some(
        (other) =>
          other.page === line.page &&
          Math.abs(other.y - line.y) < 30 &&
          RIGHTS_NOTICE.test(other.text),
      )
    ) {
      return Number(year);
    }
  }
  if (journal !== undefined) {
    for (const line of opening) {
      if (/^(19\d{2}|20\d{2})$/.test(line.text)) {
        return Number.parseInt(line.text, 10);
      }
    }
  }
  return undefined;
}

/** Extracts a conservative citation from the article's opening pages. */
export function findCitation(
  lines: TextLine[],
  metadata: DocumentMetadata,
  catalog?: JournalMetricCatalog,
  issns: string[] = [],
): PaperCitation {
  const originalOpening = openingLines(lines);
  const { opening, edges, mastheadLines } = citationOpening(originalOpening, lines);
  const evidence =
    catalog === undefined ? undefined : catalogCitation(edges, opening, catalog, issns);
  const journal = evidence?.journal ?? findJournal(mastheadLines, opening);
  return {
    title: findTitle(originalOpening, metadata, journal),
    journal,
    year: evidence?.year ?? findYear(opening, edges, journal),
  };
}
