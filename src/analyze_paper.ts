import type { JournalMetricCatalog } from "./journal_metrics.js";
import { findCitation } from "./paper_citation.js";
import { findCorrespondingAuthors } from "./paper_correspondence.js";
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
  ISBN,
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

type CaptionLabel = "Figure" | "Table";

type CaptionCandidate = {
  identifier: string;
  index: number;
  page: number;
  strength: "delimited" | "description" | "label" | "continued" | "reordered";
  splitIdentifier?: string;
};

const CAPTION_LABELS = {
  Figure: String.raw`f\s*i\s*g(?:\s*u\s*r\s*e|\s*\.?)`,
  Table: String.raw`t\s*a\s*b\s*l\s*e`,
};
// A period followed by a space can delimit a title starting with a number, e.g. "Fig. 2. 3D ...".
const NUMERIC_CAPTION_IDENTIFIER = String.raw`\d+(?:\.\d+|\s+\.\s+\d+)*[A-Za-z]?`;
const ROMAN_CAPTION_IDENTIFIER = String.raw`[IVXLCDM](?:\s*[IVXLCDM])*`;
const CAPTION_SEPARATOR = /^\s*[.:|\-\u2013\u2014]\s*/;
const CONTINUED_CAPTION = /^(?:\(\s*)?c[ou]nt(?:inued)?\.?(?=$|[\s.)])/i;
const DOT_LEADER = /(?:\.\s*){4,}\d+$/;
const CALLOUT_VERB =
  /^(?:(?:also|clearly|further|above|below|therefore|thus|similarly|instead)\s+)*(?:shows?|showing|is|are|was|were|has|have|can|could|may|must|will|would|indicates?|depicts?|demonstrates?|presents?|illustrates?|compares?|lists?|contains?|summari[sz]es?|gives?|provides?|reports?|represents?|reveals?|includes?|describes?)\b/i;
const CALLOUT_END = /(?:\b(?:in|with|of|from|to|as|at|and|or|see|compare)|\()$/i;

function captionIdentifier(value: string, label: CaptionLabel): string {
  const compact = value.replace(/\s+/g, "");
  if (/^\d/.test(compact)) {
    return label === "Figure" ? compact.replace(/[a-z]$/i, "") : compact.toUpperCase();
  }
  return compact.toUpperCase();
}

function linesContinue(first: TextLine | undefined, second: TextLine): boolean {
  if (first === undefined || first.page !== second.page) {
    return false;
  }
  const gap = first.y - second.y;
  const scale = Math.max(first.size, second.size);
  return gap > 0 && gap <= scale * 1.6 && Math.abs(first.x - second.x) <= scale * 1.5;
}

function splitCaptionLine(labelLine: TextLine, next: TextLine | undefined): next is TextLine {
  if (next === undefined || next.page !== labelLine.page) {
    return false;
  }
  const sameBaseline =
    Math.abs(labelLine.y - next.y) <= 1.5 &&
    next.x >= labelLine.x &&
    next.x - labelLine.x <= labelLine.size * labelLine.text.length;
  return sameBaseline || linesContinue(labelLine, next);
}

function neighboringCaption(
  candidate: CaptionCandidate,
  identifier: string,
  candidates: Map<string, CaptionCandidate>,
): boolean {
  const number = identifier.match(/^(.*?)(\d+)$/);
  if (number?.[1] === undefined || number[2] === undefined) {
    return false;
  }
  const ordinal = Number(number[2]);
  const previous = candidates.get(number[1] + String(ordinal - 1));
  const next = candidates.get(number[1] + String(ordinal + 1));
  return (
    (previous !== undefined && previous.page <= candidate.page) ||
    (next !== undefined && next.page >= candidate.page)
  );
}

function findCaptions(
  lines: TextLine[],
  label: CaptionLabel,
  supplementaryLines: Set<number>,
): { reference: PageReference; index: number }[] {
  const word = CAPTION_LABELS[label];
  const identifierPattern =
    label === "Figure"
      ? NUMERIC_CAPTION_IDENTIFIER
      : `(?:${NUMERIC_CAPTION_IDENTIFIER}|${ROMAN_CAPTION_IDENTIFIER})`;
  const start = new RegExp(String.raw`^${word}\s*(${identifierPattern})(?![\p{L}\d])(.*)$`, "iu");
  const splitLabel = new RegExp(`^${word}$`, "i");
  const reordered = new RegExp(String.raw`^(.+?)\s+${word}\s*(${identifierPattern})$`, "i");
  const referencedIdentifier = String.raw`${identifierPattern}(?![\p{L}\d])`;
  const callout = new RegExp(
    String.raw`\b(?:${word})s?\s*(${referencedIdentifier}(?:\s*(?:,|and|or|[\-\u2013\u2014])\s*${referencedIdentifier})*)`,
    "giu",
  );
  const identifiers = new RegExp(referencedIdentifier, "giu");
  const listHeading = new RegExp(`^list of ${label}s$`, "i");
  const candidates: CaptionCandidate[] = [];
  const references = new Set<string>();
  let listPage: number | undefined;
  for (const [index, line] of lines.entries()) {
    if (listHeading.test(line.text)) {
      listPage = line.page;
    }
    if (supplementaryLines.has(index) || listPage === line.page || DOT_LEADER.test(line.text)) {
      continue;
    }
    const previous = lines[index - 1];
    const next = lines[index + 1];
    const leading = start.exec(line.text);
    const split =
      splitLabel.test(line.text) && splitCaptionLine(line, next)
        ? start.exec(`${line.text} ${next.text}`)
        : null;
    const match = leading ?? split;
    const value = match?.[1];
    let remainder = match?.[2] ?? "";
    // Some PDFs put the same figure title on the next line and read the label last.
    const trailing = value === undefined ? reordered.exec(line.text) : null;
    const title = trailing?.[1];
    const reorderedTitle =
      title !== undefined &&
      next !== undefined &&
      linesContinue(line, next) &&
      (next.text.startsWith(`${title}.`) ||
        next.text.startsWith(`${title} .`) ||
        (next.text.endsWith("-") && title.startsWith(next.text.slice(0, -1))));

    if (reorderedTitle && trailing?.[2] !== undefined) {
      candidates.push({
        identifier: captionIdentifier(trailing[2], label),
        index,
        page: line.page,
        strength: "reordered",
      });
      continue;
    }
    if (value === undefined) {
      for (const reference of line.text.matchAll(callout)) {
        for (const identifier of (reference[1] ?? "").matchAll(identifiers)) {
          references.add(captionIdentifier(identifier[0], label));
        }
      }
      continue;
    }

    let identifier = captionIdentifier(value, label);
    const spacedDot = /^(\d+)\s+\.\s+\d/.exec(value);
    let splitIdentifier: string | undefined;
    // A spaced dot may separate a chapter number from its item, or precede a numerical title.
    if (spacedDot?.[1] !== undefined) {
      splitIdentifier = identifier;
      identifier = spacedDot[1];
    }
    const splitNumber = /^((?:\s+[0-9Il])+)(?=\s*[.:|-](?!\d))/.exec(remainder);
    if (
      splitIdentifier === undefined &&
      /^\d+$/.test(identifier) &&
      splitNumber?.[1] !== undefined
    ) {
      splitIdentifier = identifier + splitNumber[1].replace(/\s/g, "").replace(/[Il]/g, "1");
      remainder = remainder.slice(splitNumber[1].length);
    }
    const delimited = CAPTION_SEPARATOR.test(remainder);
    const description = remainder.replace(CAPTION_SEPARATOR, "").trim();
    const precedingCallout =
      previous !== undefined &&
      previous.fontName === line.fontName &&
      linesContinue(previous, line) &&
      CALLOUT_END.test(previous.text);
    if (
      /^[,;)\]'\u2019]/.test(remainder.trim()) ||
      /^[\u2013\u2014-]\d/.test(remainder) ||
      (!delimited &&
        (CALLOUT_VERB.test(description) || /^(?:and|or|through|in|of|from)\b/.test(description))) ||
      precedingCallout ||
      (split !== null && leading === null && description !== "" && !delimited)
    ) {
      references.add(identifier);
      continue;
    }
    candidates.push({
      identifier,
      index,
      page: line.page,
      strength: CONTINUED_CAPTION.test(description)
        ? "continued"
        : description === ""
          ? "label"
          : delimited
            ? "delimited"
            : "description",
      splitIdentifier,
    });
  }

  const captionByIdentifier = new Map<string, CaptionCandidate>();
  for (const candidate of candidates) {
    if (candidate.splitIdentifier === undefined && candidate.strength !== "reordered") {
      preferCaption(captionByIdentifier, candidate.identifier, candidate);
    }
  }
  const numberedCandidates = new Map(captionByIdentifier);
  for (const candidate of candidates) {
    if (candidate.strength === "reordered") {
      numberedCandidates.set(candidate.identifier, candidate);
    } else if (candidate.splitIdentifier?.includes(".") === true) {
      numberedCandidates.set(candidate.splitIdentifier, candidate);
    }
  }
  for (const candidate of candidates) {
    const { identifier, splitIdentifier } = candidate;
    if (candidate.strength === "reordered") {
      if (
        references.has(identifier) ||
        neighboringCaption(candidate, identifier, numberedCandidates)
      ) {
        preferCaption(captionByIdentifier, identifier, candidate);
      }
    } else if (splitIdentifier !== undefined) {
      const resolved =
        references.has(splitIdentifier) ||
        neighboringCaption(candidate, splitIdentifier, numberedCandidates)
          ? splitIdentifier
          : identifier;
      preferCaption(captionByIdentifier, resolved, candidate);
    }
  }
  return [...captionByIdentifier.entries()]
    .sort(([, first], [, second]) => first.index - second.index)
    .map(([identifier, caption]) => ({
      reference: { label: `${label} ${identifier}`, page: caption.page },
      index: caption.index,
    }));
}

function preferCaption(
  captions: Map<string, CaptionCandidate>,
  identifier: string,
  candidate: CaptionCandidate,
): void {
  const strength = { continued: 0, label: 1, reordered: 2, description: 2, delimited: 3 };
  const existing = captions.get(identifier);
  if (existing === undefined || strength[candidate.strength] > strength[existing.strength]) {
    captions.set(identifier, candidate);
  }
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
    for (const match of line.text.matchAll(
      /\b(?:[ep]-?)?ISSN(?:-L|\s*\((?:print|online)\))?\s*:?\s*(\d{4}-\d{3}[\dX])\b/gi,
    )) {
      if (match[1] !== undefined) {
        issns.add(match[1].toUpperCase());
      }
    }
  }
  const result = [...issns];
  return result;
}

// Use only the selected main caption line. Nearby text can belong to another column.
function findReadingClue(
  lines: TextLine[],
  captions: { reference: PageReference; index: number }[],
): PaperReport["readingClue"] {
  for (const { reference, index } of captions.sort((a, b) => a.index - b.index)) {
    const text = lines[index]?.text ?? "";
    if (/\b(?:error bars?|confidence intervals?|standard (?:deviation|error)s?)\b/i.test(text))
      return { ...reference, kind: "Variation" };
    if (/\b(?:n\s*=\s*\d+|\d+ (?:participants|patients|samples|replicates))\b/i.test(text))
      return { ...reference, kind: "Sample size" };
    if (
      /\b(?:versus|vs\.|compared (?:with|to)|control group|treated and untreated|comparison of)\s/i.test(
        text,
      )
    )
      return { ...reference, kind: "Comparison" };
  }
  return undefined;
}

function publisherType(text: string): ArticleType | undefined {
  // PDF text can join a running page number or an access badge to the type.
  const label = text
    .replace(/^(?:type\s*:?\s+|open access\s+|\d+\s+)/i, "")
    .replace(/\s+(?:open access|\d+)$/i, "")
    .replace(/[.\s-]/g, "")
    .toLowerCase();
  if (
    /^(?:(?:systematic|mini|scoping|narrative|meeting|invited|critical)?review(?:articles?|papers?)?|metaanalysis|systematicreviewandmetaanalysis)$/.test(
      label,
    )
  )
    return "Review";
  if (/^(?:researchletter|letters?(?:totheeditor|tonature)?|correspondence)$/.test(label))
    return "Letter / correspondence";
  if (
    /^(?:originalresearcharticle|briefresearchreport|originalresearch|originalarticles?|research(?:papers?|articles?))$/.test(
      label,
    )
  )
    return "Research article";
  if (
    /^(?:(?:short|brief|rapid|accelerated)?communications?|technical(?:note|report|advance)|methodologyarticle|shortreport|editorial|perspective|primer|commentary|addendum|meetingabstract|studyprotocol|ways&means|insight)$/.test(
      label,
    )
  )
    return "Other";
  return undefined;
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
  if (journal === undefined) {
    const boundary = lines.findIndex(
      (line) => line.page > 6 || /^(?:references|bibliography)$/i.test(line.text),
    );
    const front = boundary === -1 ? lines : lines.slice(0, boundary);
    const isbn = front.find((line) => ISBN.test(line.text));
    if (
      isbn !== undefined &&
      front.some(
        (line) =>
          line.page === isbn.page &&
          /^(?:copyright|©|library of congress cataloging)/i.test(line.text),
      )
    ) {
      return { type: "Book", evidence: { label: isbn.text, page: isbn.page } };
    }
  }
  // Some layouts place the masthead after the abstract in extracted text.
  // Keep ambiguous single words such as "Correspondence" out of the body.
  let inBody = false;
  for (const [index, line] of earlyLines.entries()) {
    if (/^(?:references|bibliography)$/i.test(line.text)) break;
    if (/^(?:abstract|introduction)\b/i.test(line.text)) inBody = true;
    if (
      !inBody &&
      index < 5 &&
      /^supplement(?:al|ary) (?:information|data|materials?)$/i.test(line.text)
    ) {
      return { type: "Other", evidence: { label: line.text, page: line.page } };
    }
    if (inBody && !/\b(?:articles?|papers?|type|research)\b/i.test(line.text)) continue;
    const type = publisherType(line.text);
    if (type !== undefined) {
      return { type, evidence: { label: line.text, page: line.page } };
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
export function analyzePaper(pdf: PdfText, catalog?: JournalMetricCatalog): PaperReport {
  const lines = readableLines(pdf);
  const { sections, references, auxiliarySections, supplementaryLineIndexes, bookOutline } =
    findSections(lines);
  const figureCaptions = findCaptions(lines, "Figure", supplementaryLineIndexes);
  const tableCaptions = findCaptions(lines, "Table", supplementaryLineIndexes);
  const figures = figureCaptions.map((caption) => caption.reference);
  const tables = tableCaptions.map((caption) => caption.reference);
  const studySites = findStudySites(lines);
  const correspondingAuthors = findCorrespondingAuthors(lines, AFFILIATION_PATTERN);
  const affiliations = affiliationEntries(lines);
  const correspondingAuthorCountry = findCorrespondingAuthorCountry(lines, correspondingAuthors);
  const affiliationLocation: AffiliationLocation | undefined =
    correspondingAuthorCountry === undefined
      ? findAffiliationLocation(affiliations)
      : { label: correspondingAuthorCountry.name, source: "corresponding-author" };
  const totalCharacters = countCharacters(lines);
  const issns = findIssns(lines);
  const citation = findCitation(lines, pdf.metadata, catalog, issns);
  // A cited preprint or a DOI alone says nothing about the uploaded version.
  const preprint = lines.find(
    (line) =>
      line.page === 1 &&
      /^(?:(?:bioRxiv|medRxiv) preprint(?:$|\s+(?:doi\b|this version))|preprint version$|this (?:article|manuscript) is a preprint\b)/i.test(
        line.text,
      ),
  );
  // Publisher cover sheets can include the parent book's ISBN and contents.
  const chapter = lines.find(
    (line) =>
      line.page === 1 &&
      /^this chapter was (?:originally )?published in (?:the )?book\b/i.test(line.text),
  );
  const articleType =
    chapter !== undefined
      ? { type: "Other" as const, evidence: { label: chapter.text, page: chapter.page } }
      : bookOutline === undefined
        ? findArticleType(lines, sections, citation.journal)
        : { type: "Book" as const, evidence: bookOutline };
  const report: PaperReport = {
    ...citation,
    doi: findDoi(lines, pdf.metadata.doi),
    pmid: findPmid(lines),
    issns,
    articleType: articleType.type,
    articleTypeEvidence: articleType.evidence,
    preprintEvidence:
      preprint === undefined ? undefined : { label: preprint.text, page: preprint.page },
    pageCount: pdf.pageCount,
    textlessPages: pdf.textlessPages,
    totalCharacters,
    sections,
    auxiliarySections,
    references,
    figures,
    tables,
    readingClue: findReadingClue(lines, [...figureCaptions, ...tableCaptions]),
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
