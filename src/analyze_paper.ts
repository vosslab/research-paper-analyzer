import { findCitation } from "./paper_citation.js";
import type {
  AffiliationLocation,
  ArticleType,
  CorrespondingAuthor,
  PageReference,
  PaperReport,
  PdfText,
  TextLine,
} from "./paper_report.ts";
import {
  countCharacters,
  findSections,
  isMethodsHeading,
  isResultsHeading,
} from "./paper_sections.js";

type Country = {
  name: string;
  continent: string;
  aliases: string[];
};

const COUNTRIES: Country[] = [
  { name: "Australia", continent: "Australia", aliases: [] },
  { name: "Austria", continent: "Europe", aliases: [] },
  { name: "Belgium", continent: "Europe", aliases: [] },
  { name: "Brazil", continent: "South America", aliases: [] },
  { name: "Canada", continent: "North America", aliases: [] },
  { name: "China", continent: "Asia", aliases: ["People's Republic of China"] },
  { name: "Denmark", continent: "Europe", aliases: [] },
  { name: "Finland", continent: "Europe", aliases: [] },
  { name: "France", continent: "Europe", aliases: [] },
  { name: "Germany", continent: "Europe", aliases: [] },
  { name: "India", continent: "Asia", aliases: [] },
  { name: "Ireland", continent: "Europe", aliases: [] },
  { name: "Israel", continent: "Asia", aliases: [] },
  { name: "Italy", continent: "Europe", aliases: [] },
  { name: "Japan", continent: "Asia", aliases: [] },
  { name: "Mexico", continent: "North America", aliases: [] },
  { name: "Netherlands", continent: "Europe", aliases: ["The Netherlands"] },
  { name: "New Zealand", continent: "Australia", aliases: [] },
  { name: "Norway", continent: "Europe", aliases: [] },
  { name: "Poland", continent: "Europe", aliases: [] },
  { name: "Portugal", continent: "Europe", aliases: [] },
  { name: "Singapore", continent: "Asia", aliases: [] },
  { name: "South Africa", continent: "Africa", aliases: [] },
  { name: "South Korea", continent: "Asia", aliases: ["Republic of Korea"] },
  { name: "Spain", continent: "Europe", aliases: [] },
  { name: "Sweden", continent: "Europe", aliases: [] },
  { name: "Switzerland", continent: "Europe", aliases: [] },
  { name: "Taiwan", continent: "Asia", aliases: [] },
  { name: "United Kingdom", continent: "Europe", aliases: ["UK", "England", "Scotland", "Wales"] },
  {
    name: "United States",
    continent: "North America",
    aliases: ["USA", "U.S.A.", "United States of America"],
  },
];

const DATA_VERBS =
  /\b(measured|quantified|assessed|observed|recorded|collected|tested|analy[sz]ed|detected|sequenced)\b/i;

function normalizedText(value: string): string {
  const normalized = value.normalize("NFC").replace(/\s+/g, " ").trim();
  return normalized;
}

function readableLines(pdf: PdfText): TextLine[] {
  const lines: TextLine[] = [];
  for (const line of pdf.lines) {
    const text = normalizedText(line.text);
    if (text.length > 0) {
      lines.push({ ...line, text });
    }
  }
  return lines;
}

function deduplicateCaptionReferences(references: PageReference[]): PageReference[] {
  const unique = new Map<string, PageReference>();
  for (const reference of references) {
    const key = reference.label.toLowerCase();
    if (!unique.has(key)) {
      unique.set(key, reference);
    }
  }
  return [...unique.values()];
}

const FIGURE_CAPTION = /^(?:figure|fig\.?)\s*(\d+)([A-Za-z]?)(?=$|[.:|]|\s)(.*)$/i;
const TABLE_CAPTION = /^[Tt][Aa][Bb][Ll][Ee]\s*(\d+[A-Za-z]?|[IVXLCDM]+)(?=$|[.:|]|\s)(.*)$/;
const CALLOUT_VERB =
  /^\s+(?:shows?|showing|is|are|was|were|demonstrates?|presents?|illustrates?|compares?|lists?|contains?|summarizes?|gives?|provides?)\b/i;

function captionIdentifier(text: string, label: "Figure" | "Table"): string | undefined {
  const match = text.match(label === "Figure" ? FIGURE_CAPTION : TABLE_CAPTION);
  const identifier = match?.[1];
  const remainder = label === "Figure" ? match?.[3] : match?.[2];
  if (identifier === undefined || remainder === undefined) {
    return undefined;
  }
  return remainder.startsWith(",") || CALLOUT_VERB.test(remainder) ? undefined : identifier;
}

function findCaptions(
  lines: TextLine[],
  label: "Figure" | "Table",
  supplementaryLines: Set<number>,
): PageReference[] {
  const splitLabel = new RegExp(`^${label}$`, "i");
  const identifierOnly = /^(\d+)[A-Za-z]?$/;
  const captions: PageReference[] = [];
  for (const [index, line] of lines.entries()) {
    if (supplementaryLines.has(index)) {
      continue;
    }
    const matched = captionIdentifier(line.text, label);
    const nextLine = lines[index + 1];
    const splitMatch =
      matched === undefined &&
      splitLabel.test(line.text) &&
      nextLine?.page === line.page &&
      nextLine !== undefined
        ? nextLine.text.match(identifierOnly)
        : null;
    const identifier = matched ?? splitMatch?.[1];
    if (identifier === undefined || /^s/i.test(identifier)) {
      continue;
    }
    captions.push({
      label: `${label} ${label === "Figure" ? identifier.replace(/[A-Za-z]$/, "") : identifier}`,
      page: line.page,
    });
  }
  return deduplicateCaptionReferences(captions);
}

function firstMatch(
  lines: TextLine[],
  pattern: RegExp,
): { line: TextLine; match: RegExpMatchArray } | undefined {
  for (const line of lines) {
    const match = line.text.match(pattern);
    if (match !== null) {
      return { line, match };
    }
  }
  return undefined;
}

function findDoi(lines: TextLine[], metadataDoi: string | undefined): string | undefined {
  if (metadataDoi !== undefined) {
    return metadataDoi;
  }
  const match = firstMatch(lines, /\b10\.\d{4,9}\/[\w.()/:;-]+\b/i);
  const doi = match?.match[0];
  return doi;
}

function findPmid(lines: TextLine[]): string | undefined {
  const match = firstMatch(lines, /\bPMID\s*:\s*(\d+)\b/i);
  const pmid = match?.match[1];
  return pmid;
}

function findIssns(lines: TextLine[]): string[] {
  const issns = new Set<string>();
  for (const line of lines.slice(0, 80)) {
    const match = line.text.match(/\bISSN\s*:?[ ]*(\d{4}-\d{3}[\dX])\b/i);
    if (match?.[1] !== undefined) {
      issns.add(match[1].toUpperCase());
    }
  }
  const result = [...issns];
  return result;
}

function findArticleType(
  lines: TextLine[],
  sections: PaperReport["sections"],
  journal: string | undefined,
): { type: ArticleType; evidence?: PageReference } {
  const firstPage = lines[0]?.page ?? 1;
  const earlyLines = lines.filter((line) => line.page <= firstPage + 1);
  const thesis = earlyLines.find((line, index) => {
    const next = earlyLines[index + 1];
    const candidate = next?.page === line.page ? `${line.text} ${next.text}` : line.text;
    return /^(?:an? |this )?(?:doctoral |master'?s )?(?:thesis|dissertation)\s+(?:presented|submitted)\b/i.test(
      candidate,
    );
  });
  if (thesis !== undefined) {
    return { type: "Thesis / dissertation", evidence: { label: thesis.text, page: thesis.page } };
  }
  for (const line of earlyLines) {
    if (
      /^(?:type\s*:?\s+)?(?:(?:systematic|mini|scoping|narrative) review|review(?: articles?)?)$/i.test(
        line.text,
      )
    ) {
      return { type: "Review", evidence: { label: line.text, page: line.page } };
    }
    if (/^(research letter|letter|letter to the editor|correspondence)$/i.test(line.text)) {
      return { type: "Letter / correspondence", evidence: { label: line.text, page: line.page } };
    }
    if (
      /^(?:type\s*:?\s+)?(?:original research article|brief research report|original (?:research|article)|research article)$/i.test(
        line.text,
      )
    ) {
      return { type: "Research article", evidence: { label: line.text, page: line.page } };
    }
  }
  const contents = earlyLines.find((line) => /^(?:table of )?contents$/i.test(line.text));
  if (
    journal === undefined &&
    contents !== undefined &&
    earlyLines.filter(
      (line) =>
        line.page === contents.page && /^\d+(?:\.\d+)*\s+.+(?:\.\s*){4,}\d+$/.test(line.text),
    ).length >= 2
  ) {
    return { type: "Undetermined" };
  }
  const hasMethods = sections.some((section) => isMethodsHeading(section.heading));
  const hasResults = sections.some((section) => isResultsHeading(section.heading));
  const abstractMethods = earlyLines.find((line) => /^METHODS[: ]+\p{Lu}/u.test(line.text));
  const abstractResults =
    abstractMethods !== undefined &&
    earlyLines.some(
      (line) => line.page === abstractMethods.page && /^RESULTS[: ]+\p{Lu}/u.test(line.text),
    );
  if ((hasMethods && hasResults) || abstractResults) {
    return { type: "Likely research article" };
  }
  return { type: "Undetermined" };
}

function countriesInText(text: string): Country[] {
  const found: Country[] = [];
  for (const country of COUNTRIES) {
    const names = [country.name, ...country.aliases];
    if (names.some((name) => new RegExp(`\\b${escapeRegExp(name)}\\b`, "i").test(text))) {
      found.push(country);
    }
  }
  return found;
}

function formatCountry(country: Country): string {
  return `${country.name} (${country.continent})`;
}

function escapeRegExp(value: string): string {
  const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return escaped;
}

const AFFILIATION_PATTERN =
  /\b(department|university|institute|institution|school|faculty|hospital|centre|center|laboratory|laboratories)\b/i;
const AFFILIATION_START_PATTERN = /^\d+\.\s+/;
const CORRESPONDENCE_PATTERN =
  /^[*\u2020\u2021#\s]*(?:correspondence(?: and requests for materials)?|corresponding authors?)\s*(?:to|[:.])?\s*(.*)$/i;

function isGutterNumber(line: TextLine): boolean {
  return line.x < 80 && /^\d+$/.test(line.text);
}

function affiliationEntries(lines: TextLine[]): string[] {
  const frontMatter = lines.filter((line) => line.page <= 2).slice(0, 160);
  const entries: string[] = [];
  for (const [index, line] of frontMatter.entries()) {
    if (!AFFILIATION_PATTERN.test(line.text)) {
      continue;
    }
    let entry = line.text;
    if (countriesInText(entry).length === 0) {
      for (const following of frontMatter.slice(index + 1, index + 5)) {
        if (following.page !== line.page || CORRESPONDENCE_PATTERN.test(following.text)) {
          break;
        }
        if (
          AFFILIATION_START_PATTERN.test(following.text) &&
          AFFILIATION_PATTERN.test(following.text)
        ) {
          break;
        }
        if (isGutterNumber(following)) {
          continue;
        }
        entry = `${entry} ${following.text}`;
        if (countriesInText(entry).length > 0) {
          break;
        }
      }
    }
    if (countriesInText(entry).length > 0) {
      entries.push(entry);
    }
  }
  const unique = new Map<string, string>();
  for (const entry of entries) {
    const key = normalizedText(entry)
      .toLowerCase()
      .replace(/^[*\u2020\u2021#\d,\s]+/, "");
    if (!unique.has(key)) {
      unique.set(key, entry);
    }
  }
  return [...unique.values()];
}

function findAffiliationCountries(entries: string[]): string[] {
  const countries = new Map<string, Country>();
  for (const entry of entries) {
    for (const country of countriesInText(entry)) {
      countries.set(country.name, country);
    }
  }
  return [...countries.values()].map(formatCountry);
}

function findCorrespondingAuthorCountry(
  lines: TextLine[],
  authors: CorrespondingAuthor[],
): Country | undefined {
  if (authors.length === 0) {
    return undefined;
  }
  const frontMatter = lines.filter((line) => line.page <= 2);
  const countries = new Map<string, Country>();
  for (const author of authors) {
    const authorLine = frontMatter.find(
      (line) =>
        CORRESPONDENCE_PATTERN.test(line.text) &&
        line.text.toLocaleLowerCase().includes(author.name.toLocaleLowerCase()) &&
        countriesInText(line.text).length > 0,
    );
    const match = authorLine === undefined ? undefined : countriesInText(authorLine.text)[0];
    if (match === undefined) {
      return undefined;
    }
    countries.set(match.name, match);
  }
  return countries.size === 1 ? countries.values().next().value : undefined;
}

function findAffiliationLocation(entries: string[]): AffiliationLocation | undefined {
  const countryVotes = new Map<string, { country: Country; count: number }>();
  for (const entry of entries) {
    for (const country of countriesInText(entry)) {
      const vote = countryVotes.get(country.name);
      if (vote === undefined) {
        countryVotes.set(country.name, { country, count: 1 });
      } else {
        vote.count += 1;
      }
    }
  }
  const votes = [...countryVotes.values()];
  const mostCountryVotes = Math.max(...votes.map((vote) => vote.count));
  const countryWinners = votes.filter((vote) => vote.count === mostCountryVotes);
  if (countryWinners.length === 1) {
    const winner = countryWinners[0];
    if (winner !== undefined) {
      return { label: winner.country.name, source: "affiliation-country" };
    }
  }
  const regionVotes = new Map<string, number>();
  for (const vote of votes) {
    regionVotes.set(
      vote.country.continent,
      (regionVotes.get(vote.country.continent) ?? 0) + vote.count,
    );
  }
  const regions = [...regionVotes.entries()];
  const mostRegionVotes = Math.max(...regions.map(([, count]) => count));
  const regionWinners = regions.filter(([, count]) => count === mostRegionVotes);
  if (regionWinners.length !== 1) {
    return undefined;
  }
  const winner = regionWinners[0];
  return winner === undefined ? undefined : { label: winner[0], source: "affiliation-region" };
}

function findStudySites(lines: TextLine[]): { sites: string[]; evidence: PageReference[] } {
  const sites: string[] = [];
  const evidence: PageReference[] = [];
  const contextPattern =
    /\b(study sites?|study was conducted|participants? (?:were )?(?:recruited|enrolled)|samples? (?:were )?collected|patients? (?:were )?(?:recruited|enrolled)|cohort (?:was )?(?:recruited|enrolled))\b/i;
  for (const line of lines) {
    if (!contextPattern.test(line.text)) {
      continue;
    }
    const countries = countriesInText(line.text).map(formatCountry);
    for (const country of countries) {
      if (!sites.includes(country)) {
        sites.push(country);
      }
    }
    if (countries.length > 0) {
      evidence.push({ label: line.text, page: line.page });
    }
  }
  return { sites, evidence };
}

function findCorrespondingAuthors(lines: TextLine[]): CorrespondingAuthor[] {
  const authors: CorrespondingAuthor[] = [];
  const firstPages = lines.filter((candidate) => candidate.page <= 2);
  const bylineCandidates = uniqueNames(
    firstPages
      .filter(
        (line) =>
          !isCorrespondenceLine(line.text) &&
          !/\b(?:e-?mail|email address)\b|@/i.test(line.text) &&
          !/^\(/.test(line.text),
      )
      .flatMap((line) => extractNames(line.text)),
  );

  for (const [index, line] of lines.entries()) {
    if (!isCorrespondenceLine(line.text)) continue;
    const contactText = contactBlock(lines, index);
    if (/^[*\u2020\u2021!]/.test(line.text)) {
      const starred = starredByline(lines, index);
      if (starred !== undefined) authors.push(starred);
    }
    const named = contactText.match(
      /^(?:to\s*:?[\s]*|:\s*)?((?:[A-Z][\p{L}.'-]*\.?\s+){1,3}[A-Z][\p{L}.'-]+)\b/u,
    )?.[1];
    if (named !== undefined && isLikelyName(named) && !/^(?:[A-Z]\.){1,3}\s/.test(named)) {
      authors.push({ name: named, page: line.page });
    }
    if (!/\bCorresponding author\b/i.test(line.text)) {
      for (const name of namesInContactBlock(contactText)) authors.push({ name, page: line.page });
    }
    const parenthetical = contactText.match(
      /\(([A-Z](?:\.[A-Z])+\.|(?:[A-Z][\p{L}.'-]*\.?\s+){1,3}[A-Z][\p{L}.'-]+)\)/u,
    )?.[1];
    const initials =
      parenthetical?.match(/^(?:[A-Z]\.){1,3}$/)?.[0] ??
      contactText.match(/\b(?:[A-Z]\.){1,3}/)?.[0];
    const byInitials = initials === undefined ? [] : namesForInitials(bylineCandidates, initials);
    const parentheticalInitials =
      parenthetical === undefined
        ? []
        : bylineCandidates.filter(
            (name) => initialsForName(name) === initialsForName(parenthetical),
          );
    const namedByInitials = uniqueNames([...byInitials, ...parentheticalInitials]);
    if (named === undefined && namedByInitials.length === 1) {
      const name = namedByInitials[0];
      if (name !== undefined) authors.push({ name, page: line.page });
    }
    const addresses = contactText.match(/[A-Z0-9._%+-]+@[^\s,;<>]+/gi) ?? [];
    if (named === undefined && namedByInitials.length === 0) {
      for (const address of addresses) {
        const byEmail = namesForEmail(bylineCandidates, address);
        if (byEmail.length === 1) {
          const name = byEmail[0];
          if (name !== undefined) authors.push({ name, page: line.page });
        }
      }
    }
  }

  const unique = new Map<string, CorrespondingAuthor>();
  for (const author of authors.map((author) => ({
    ...author,
    name: expandAbbreviatedAuthor(author.name, bylineCandidates),
  }))) {
    if (!unique.has(author.name.toLowerCase())) {
      unique.set(author.name.toLowerCase(), author);
    }
  }
  const result = [...unique.values()];
  return result;
}

function contactBlock(lines: TextLine[], index: number): string {
  const current = lines[index];
  if (current === undefined) return "";
  const requestLine = /\bCorrespondence and requests for materials\b/i.test(current.text);
  const authorNote = /\bCorresponding author\b/i.test(current.text);
  const first = current.text
    .replace(CORRESPONDENCE_PATTERN, "$1")
    .replace(/^.*\bCorrespondence and requests for materials\b/i, "")
    .trim();
  const following: string[] = [];
  for (const line of lines.slice(index + 1, index + 8)) {
    if (line.page !== current.page) break;
    if (
      (requestLine && following.length === 0) ||
      (authorNote && following.length < 5) ||
      /^[Ee]-?mail(?: address)?\s*:/i.test(line.text) ||
      /^\(/.test(line.text) ||
      /^\d+$/.test(line.text) ||
      /\b[A-Z0-9._%+-]+@/i.test(line.text)
    ) {
      following.push(line.text);
      continue;
    }
    break;
  }
  return [first, ...following].join(" ");
}

function isCorrespondenceLine(value: string): boolean {
  return (
    CORRESPONDENCE_PATTERN.test(value) ||
    /\bCorrespondence and requests for materials\b/i.test(value) ||
    /\bTo whom correspondence should be addressed\b/i.test(value)
  );
}

function namesInContactBlock(value: string): string[] {
  const names: string[] = [];
  const normalized = value.replace(/\s+-\s+/g, "-");
  const pattern = /(?:^|[,;]|\bor\b)\s*((?:[A-Z][\p{L}.'-]*\.?\s+){1,3}[A-Z][\p{L}.'-]+)/gu;
  for (const match of normalized.matchAll(pattern)) {
    const name = match[1];
    if (name !== undefined && isLikelyName(name)) names.push(name);
  }
  return uniqueNames(names);
}

function namesForInitials(names: string[], initials: string): string[] {
  const compact = initials.replace(/\./g, "");
  return names.filter((name) => initialsForName(name) === compact);
}

function namesForEmail(names: string[], address: string): string[] {
  const local =
    address
      .split("@", 1)[0]
      ?.replace(/[^a-z]/gi, "")
      .toLowerCase() ?? "";
  if (local.length < 3) return [];
  return names.filter((name) => {
    const compact = name.replace(/[^a-z]/gi, "").toLowerCase();
    const words = name.split(/\s+/);
    const given = (words[0] ?? "").replace(/[^a-z]/gi, "").toLowerCase();
    const surname = (words[words.length - 1] ?? "").replace(/[^a-z]/gi, "").toLowerCase();
    const abbreviatedEmailName =
      given.length >= 5 &&
      local.startsWith(given.slice(0, 5)) &&
      local.endsWith(surname.slice(0, 1));
    return (
      compact.includes(local) ||
      local.includes(compact) ||
      local.includes(surname) ||
      abbreviatedEmailName
    );
  });
}

function uniqueNames(names: string[]): string[] {
  return [...new Map(names.map((name) => [name.toLowerCase(), name])).values()];
}

function expandAbbreviatedAuthor(name: string, candidates: string[]): string {
  const match = name.match(/^((?:[A-Z]\.){1,3})\s+([A-Z][\p{L}.'-]+)$/u);
  if (match?.[1] === undefined || match[2] === undefined) return name;
  const initials = match[1].replace(/\./g, "");
  const surname = match[2].toLowerCase();
  const matches = candidates.filter((candidate) => {
    const parts = candidate.split(/\s+/);
    return (
      parts[parts.length - 1]?.toLowerCase() === surname &&
      initialsForName(candidate).startsWith(initials)
    );
  });
  return matches.length === 1 ? (matches[0] ?? name) : name;
}

function starredByline(lines: TextLine[], contactIndex: number): CorrespondingAuthor | undefined {
  const contact = lines[contactIndex];
  if (contact === undefined) return undefined;
  const marker = contact.text.match(/^[*\u2020\u2021!]/)?.[0];
  if (marker === undefined) return undefined;

  const inlineByline = lines
    .filter((line) => line.page === contact.page && line.text.endsWith(marker))
    .flatMap((line) => {
      const names = extractNames(line.text.slice(0, -marker.length).replace(/\d+$/, ""));
      const name = names[names.length - 1];
      return name === undefined ? [] : [{ name, page: line.page }];
    })[0];
  if (inlineByline !== undefined) return inlineByline;

  const markedByline = lines
    .filter((line) => line.page === contact.page && line.text === marker)
    .flatMap((markerLine) =>
      lines
        .filter((candidate) => {
          const baselineTolerance = Math.max(4, candidate.size * 0.4, markerLine.size * 0.4);
          return (
            candidate.page === markerLine.page &&
            candidate.x < markerLine.x &&
            markerLine.x - candidate.x <= 180 &&
            Math.abs(candidate.y - markerLine.y) <= baselineTolerance
          );
        })
        .flatMap((candidate) => {
          const names = extractNames(candidate.text);
          const name = names[names.length - 1];
          return name === undefined
            ? []
            : [{ name, page: candidate.page, distance: markerLine.x - candidate.x }];
        }),
    )
    .sort((first, second) => first.distance - second.distance)[0];

  return markedByline === undefined
    ? undefined
    : { name: markedByline.name, page: markedByline.page };
}

function extractNames(value: string): string[] {
  const names: string[] = [];
  const pattern = /\b((?:[A-Z][A-Za-z.'-]*\.?\s+){1,3}[A-Z][A-Za-z.'-]+)\b/g;
  const withoutAffiliationMarkers = value.replace(/\d+(?=[,*)\s])/g, "");
  for (const match of withoutAffiliationMarkers.matchAll(pattern)) {
    const name = match[1];
    if (name !== undefined) {
      const withoutConjunction = name.replace(/^(?:AND|&)\s+/i, "");
      const displayName =
        withoutConjunction === withoutConjunction.toUpperCase()
          ? titleCaseName(withoutConjunction)
          : withoutConjunction;
      if (isLikelyName(displayName)) names.push(displayName);
    }
  }
  return names;
}

function titleCaseName(value: string): string {
  return value
    .split(/\s+/)
    .map((word) =>
      /^[A-Z]\.$/.test(word)
        ? word
        : `${word.slice(0, 1).toUpperCase()}${word.slice(1).toLowerCase()}`,
    )
    .join(" ");
}

function initialsForName(value: string): string {
  return value
    .split(/\s+/)
    .map((part) => part[0] ?? "")
    .join("")
    .toUpperCase();
}

function isLikelyName(value: string): boolean {
  const result =
    /^(?:[\p{Lu}]\.\s+)?[\p{Lu}][\p{L}.'-]+(?:\s+(?:[\p{Lu}]\.|[\p{Lu}][\p{L}.'-]+|-)){1,4}$/u.test(
      value,
    );
  return result;
}

function findOriginalDataEvidence(
  lines: TextLine[],
  figures: PageReference[],
): PageReference | undefined {
  for (const figure of figures) {
    const line = lines.find(
      (candidate) => candidate.page === figure.page && candidate.text.startsWith(figure.label),
    );
    if (line !== undefined && DATA_VERBS.test(line.text)) {
      return { label: line.text, page: line.page };
    }
  }
  for (const line of lines) {
    if (DATA_VERBS.test(line.text) && /\b(results?|figure|table|we)\b/i.test(line.text)) {
      return { label: line.text, page: line.page };
    }
  }
  return undefined;
}

/**
 * Returns conservative facts from selectable PDF text. Page layout reconstruction belongs to the
 * PDF adapter, which passes lines in reading order to this pure function.
 */
export function analyzePaper(pdf: PdfText): PaperReport {
  const lines = readableLines(pdf);
  const { sections, references, auxiliarySections, supplementaryLineIndexes, bookOutline } =
    findSections(lines);
  const figures = findCaptions(lines, "Figure", supplementaryLineIndexes);
  const tables = findCaptions(lines, "Table", supplementaryLineIndexes);
  const studySites = findStudySites(lines);
  const correspondingAuthors = findCorrespondingAuthors(lines);
  const affiliations = affiliationEntries(lines);
  const correspondingAuthorCountry = findCorrespondingAuthorCountry(lines, correspondingAuthors);
  const affiliationLocation: AffiliationLocation | undefined =
    correspondingAuthorCountry === undefined
      ? findAffiliationLocation(affiliations)
      : { label: correspondingAuthorCountry.name, source: "corresponding-author" };
  const totalCharacters = countCharacters(lines);
  const citation = findCitation(lines, pdf.metadata);
  const articleType =
    bookOutline === undefined
      ? findArticleType(lines, sections, citation.journal)
      : { type: "Book" as const, evidence: bookOutline };
  const report: PaperReport = {
    ...citation,
    doi: findDoi(lines, pdf.metadata.doi),
    pmid: findPmid(lines),
    issns: findIssns(lines),
    articleType: articleType.type,
    articleTypeEvidence: articleType.evidence,
    pageCount: pdf.pageCount,
    textlessPages: pdf.textlessPages,
    totalCharacters,
    sections,
    auxiliarySections,
    references,
    figures,
    tables,
    correspondingAuthors,
    affiliationCountries: findAffiliationCountries(affiliations),
    studySites: studySites.sites,
    studySiteEvidence: studySites.evidence,
    originalDataEvidence: findOriginalDataEvidence(lines, figures),
  };
  if (affiliationLocation !== undefined) {
    report.affiliationLocation = affiliationLocation;
  }
  return report;
}
