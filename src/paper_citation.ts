import type { DocumentMetadata, TextLine } from "./paper_report.ts";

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
const VOLUME = /\b(?:volume|vol\.?|issue|no\.?|number)\s*\d+/i;
const JOURNAL_CITATION_FORMATS = [
  /^(.+?)\s*,?\s+\d{1,4}:\s*\d+(?:\s*[-\u2013]\s*\d+)?\s*,\s*(19\d{2}|20\d{2})\b/,
  /^(.+?)\s+\((19\d{2}|20\d{2})\)\.?\s+\d+[,:]/,
  /^(.+?)\s+(19\d{2}|20\d{2})[.:;]\s*\d{1,4}:\s*\d+/,
  /^(.+?)\s+\d{1,4},\s*\d+[-\u2013]\d+\s+(?:published by\s+[^\d]+)?\(?(19\d{2}|20\d{2})\b/i,
];
const LABELED_DATE = new RegExp(
  `^(?:published(?:\\s+online)?|publication date|date of publication|(?:this version )?posted)\\s*[:,-]?\\s*(?:on\\s+)?(?:(?:\\d{1,2}\\s+)?(?:${MONTH_NAME})\\.?\\s+(?:\\d{1,2},?\\s+)?)?(19\\d{2}|20\\d{2})\\b|^article in\\b.*?\\b(19\\d{2}|20\\d{2})\\b`,
  "i",
);
const DATED_VOLUME = new RegExp(
  `^(?:${MONTH_NAME})\\s+(?:19\\d{2}|20\\d{2})\\b.*\\bvol\\.?\\s*\\d`,
  "i",
);

function normalizedText(value: string): string {
  return value.normalize("NFC").replace(/\s+/g, " ").trim();
}

function openingLines(lines: TextLine[]): TextLine[] {
  const firstPage = lines[0]?.page ?? 1;
  return lines
    .filter((line) => line.page <= firstPage + 2)
    .map((line) => ({ ...line, text: normalizedText(line.text) }));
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

function journalCitation(text: string): { journal: string; year: number } | undefined {
  for (const format of JOURNAL_CITATION_FORMATS) {
    const match = text.match(format);
    const journal = cleanJournal(match?.[1] ?? "");
    if (journal !== undefined && match?.[2] !== undefined) {
      return { journal, year: Number.parseInt(match[2], 10) };
    }
  }
  return undefined;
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

function yearIn(value: string): number | undefined {
  const match = value.match(/\b(19\d{2}|20\d{2})\b/);
  return match?.[1] === undefined ? undefined : Number.parseInt(match[1], 10);
}

function findYear(opening: TextLine[], journal: string | undefined): number | undefined {
  for (const line of opening) {
    const match = line.text.match(LABELED_DATE);
    const year = match?.[1] ?? match?.[2];
    if (year !== undefined) {
      return Number.parseInt(year, 10);
    }
  }
  for (const line of opening) {
    const citation = journalCitation(line.text.replace(/^\d+\s+/, ""));
    if (citation !== undefined) {
      return citation.year;
    }
    if (VOLUME.test(line.text)) {
      const year = yearIn(line.text);
      if (year !== undefined) {
        return year;
      }
    }
  }
  for (const line of opening) {
    const match = line.text.match(/(?:\bcopyright\b|\u00A9)[^\n]{0,70}?\b(19\d{2}|20\d{2})\b/i);
    if (match?.[1] !== undefined) {
      return Number.parseInt(match[1], 10);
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
export function findCitation(lines: TextLine[], metadata: DocumentMetadata): PaperCitation {
  const opening = openingLines(lines);
  const journal = findJournal(lines, opening);
  return {
    title: findTitle(opening, metadata, journal),
    journal,
    year: findYear(opening, journal),
  };
}
