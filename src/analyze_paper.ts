import { findCitation } from "./paper_citation.js";
import type {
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

function findCaptions(lines: TextLine[], label: "Figure" | "Table"): PageReference[] {
  const pattern =
    label === "Figure"
      ? /^(?:figure|fig\.?)[ ]*(\d+[A-Za-z]?)(?:[.:]|\s)/i
      : /^table[ ]*(\d+[A-Za-z]?)(?:[.:]|\s)/i;
  const captions: PageReference[] = [];
  for (const line of lines) {
    const matched = line.text.match(pattern);
    if (matched === null) {
      continue;
    }
    const identifier = matched[1];
    if (identifier === undefined || /^s/i.test(identifier)) {
      continue;
    }
    captions.push({ label: `${label} ${identifier}`, page: line.page });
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
    if (/^(?:type\s*:?\s+)?(?:original (?:research|article)|research article)$/i.test(line.text)) {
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
    return { type: "Other", evidence: { label: contents.text, page: contents.page } };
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

function countriesInText(text: string): string[] {
  const found: string[] = [];
  for (const country of COUNTRIES) {
    const names = [country.name, ...country.aliases];
    if (names.some((name) => new RegExp(`\\b${escapeRegExp(name)}\\b`, "i").test(text))) {
      found.push(`${country.name} (${country.continent})`);
    }
  }
  return found;
}

function escapeRegExp(value: string): string {
  const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return escaped;
}

function findAffiliationCountries(lines: TextLine[]): string[] {
  const affiliationPattern =
    /\b(department|university|institute|institution|school|faculty|hospital|centre|center|laboratory|laboratories)\b/i;
  const frontMatter = lines.filter((line) => line.page === 1).slice(0, 80);
  const hasAffiliation = frontMatter.some((line) => affiliationPattern.test(line.text));
  const text = hasAffiliation
    ? frontMatter.map((line) => line.text).join(" ")
    : frontMatter
        .filter((line) => affiliationPattern.test(line.text))
        .map((line) => line.text)
        .join(" ");
  const countries = countriesInText(text);
  return countries;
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
    const countries = countriesInText(line.text);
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
  const correspondencePattern = /^(?:correspondence|corresponding author)s?\s*[:.]?\s*(.+)$/i;
  const frontMatter = lines.filter((candidate) => candidate.page <= 2);
  for (const line of frontMatter) {
    const matched = line.text.match(correspondencePattern);
    if (matched?.[1] === undefined) {
      continue;
    }
    const contactText = matched[1]
      .replace(/\S+@\S+/g, "")
      .replace(/[<>]/g, "")
      .trim();
    const names = contactText
      .split(/(?:;| and )/i)
      .map(normalizedText)
      .filter(isLikelyName);
    for (const name of names) {
      authors.push({ name, page: line.page });
    }
  }
  const firstPageLines = lines.filter((candidate) => candidate.page === 1);
  const firstPageText = firstPageLines.map((candidate) => candidate.text).join(" ");
  if (/\bcorresponding author\b/i.test(firstPageText)) {
    const markerPattern = /\b([A-Z][A-Za-z.'-]+(?:\s+[A-Z][A-Za-z.'-]+){1,3})\s*\d*\s*\*/g;
    for (const marker of firstPageText.matchAll(markerPattern)) {
      const name = marker[1];
      if (name !== undefined && isLikelyName(name)) {
        authors.push({ name, page: 1 });
      }
    }
  }
  const emails = frontMatter.flatMap((line) => {
    const addresses = line.text.match(/[A-Z0-9._%+-]+@[^\s,;<>]+/gi) ?? [];
    return addresses.map((address) => ({ address, page: line.page }));
  });
  const bylineCandidates = extractNames(firstPageText);
  for (const email of emails) {
    const localPart = email.address
      .split("@", 1)[0]
      ?.replace(/[^a-z]/gi, "")
      .toLowerCase();
    if (localPart === undefined || localPart.length < 3) {
      continue;
    }
    const matchingNames = bylineCandidates.filter((name) => {
      const compactName = name.replace(/[^a-z]/gi, "").toLowerCase();
      return compactName.includes(localPart) || localPart.includes(compactName);
    });
    if (matchingNames.length === 1) {
      const matchingName = matchingNames[0];
      if (matchingName !== undefined) {
        authors.push({ name: matchingName, page: email.page });
      }
    }
  }
  const unique = new Map<string, CorrespondingAuthor>();
  for (const author of authors) {
    if (!unique.has(author.name.toLowerCase())) {
      unique.set(author.name.toLowerCase(), author);
    }
  }
  const result = [...unique.values()];
  return result;
}

function extractNames(value: string): string[] {
  const names: string[] = [];
  const pattern = /\b([A-Z][A-Za-z.'-]+(?:\s+[A-Z][A-Za-z.'-]+){1,3})\b/g;
  for (const match of value.matchAll(pattern)) {
    const name = match[1];
    if (name !== undefined && isLikelyName(name)) {
      names.push(name);
    }
  }
  return names;
}

function isLikelyName(value: string): boolean {
  const result = /^[A-Z][A-Za-z.'-]+(?:\s+[A-Z][A-Za-z.'-]+){1,3}$/.test(value);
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
  const { sections, references } = findSections(lines);
  const figures = findCaptions(lines, "Figure");
  const tables = findCaptions(lines, "Table");
  const studySites = findStudySites(lines);
  const totalCharacters = countCharacters(lines);
  const citation = findCitation(lines, pdf.metadata);
  const articleType = findArticleType(lines, sections, citation.journal);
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
    references,
    figures,
    tables,
    correspondingAuthors: findCorrespondingAuthors(lines),
    affiliationCountries: findAffiliationCountries(lines),
    studySites: studySites.sites,
    studySiteEvidence: studySites.evidence,
    originalDataEvidence: findOriginalDataEvidence(lines, figures),
  };
  return report;
}
