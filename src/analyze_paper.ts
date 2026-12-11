import type {
  ArticleType,
  CorrespondingAuthor,
  PageReference,
  PaperReport,
  PdfText,
  Section,
  TextLine,
} from "./paper_report.ts";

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

const KNOWN_SECTION_NAMES =
  /^(abstract|introduction|background|methods?|materials and methods|experimental procedures|procedures|online methods|results?( and discussion)?|discussion|conclusions?|acknowledg(e)?ments?|references|bibliography)$/i;
const METHOD_SECTION_NAMES =
  /^(methods?|materials and methods|experimental procedures|procedures|online methods)$/i;
const REFERENCE_SECTION_NAMES = /^(references|bibliography)$/i;
const DATA_VERBS =
  /\b(measured|quantified|assessed|observed|recorded|collected|tested|analy[sz]ed|detected|sequenced)\b/i;

type HeadingLine = {
  lineIndex: number;
  page: number;
  text: string;
};

function normalizedText(value: string): string {
  const normalized = value.normalize("NFC").replace(/\s+/g, " ").trim();
  return normalized;
}

function cleanHeading(value: string): string {
  const withoutNumber = value.replace(/^\s*(?:\d+(?:\.\d+)*[.)]?|[IVXLC]+[.)])\s+/, "");
  const cleaned = withoutNumber.replace(/\s+/g, " ").trim();
  return cleaned;
}

function isAllCapsHeading(value: string): boolean {
  const letters = value.replace(/[^A-Za-z]/g, "");
  const result = letters.length > 3 && letters === letters.toUpperCase();
  return result;
}

function isHeadingLine(line: TextLine, medianSize: number, headingFonts: Set<string>): boolean {
  const text = normalizedText(line.text);
  if (text.length === 0 || text.length > 90 || /[.!?]$/.test(text)) {
    return false;
  }
  const heading = cleanHeading(text);
  if (KNOWN_SECTION_NAMES.test(heading) || isAllCapsHeading(heading)) {
    return true;
  }
  const looksLikeSubheading =
    medianSize >= 4 &&
    line.size >= medianSize * 1.2 &&
    heading.split(/\s+/).length <= 8 &&
    /^[A-Z][A-Za-z0-9 ,/()'-]+$/.test(heading) &&
    (headingFonts.size === 0 || (line.fontName !== undefined && headingFonts.has(line.fontName)));
  return looksLikeSubheading;
}

function median(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort(compareNumbers);
  const middle = Math.floor(sorted.length / 2);
  const lower = sorted[middle - 1] ?? 0;
  const upper = sorted[middle] ?? lower;
  const value = sorted.length % 2 === 0 ? (lower + upper) / 2 : upper;
  return value;
}

function compareNumbers(first: number, second: number): number {
  const difference = first - second;
  return difference;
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

function findHeadings(lines: TextLine[]): HeadingLine[] {
  const medianSize = median(lines.map((line) => line.size).filter((size) => size > 0));
  const headingFonts = new Set(
    lines
      .filter((line) => KNOWN_SECTION_NAMES.test(cleanHeading(normalizedText(line.text))))
      .map((line) => line.fontName)
      .filter((fontName): fontName is string => fontName !== undefined),
  );
  const headings: HeadingLine[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (line !== undefined && isHeadingLine(line, medianSize, headingFonts)) {
      headings.push({ lineIndex: index, page: line.page, text: cleanHeading(line.text) });
    }
  }
  return headings;
}

function charactersBetween(lines: TextLine[], start: number, end: number): number {
  const content = lines
    .slice(start, end)
    .map((line) => line.text)
    .join(" ");
  const count = Array.from(content).length;
  return count;
}

function buildSections(
  lines: TextLine[],
  headings: HeadingLine[],
): { sections: Section[]; references?: Section } {
  const sections: Section[] = [];
  let references: Section | undefined;
  const firstContentHeading = headings.find((heading) =>
    /^(abstract|introduction|background|methods?|results?( and discussion)?)$/i.test(heading.text),
  );
  const firstContentIndex = firstContentHeading?.lineIndex ?? Number.POSITIVE_INFINITY;
  const abstractOnFirstPage = headings.find(
    (heading) => /^abstract$/i.test(heading.text) && heading.page === 1,
  );
  const topLevelHeadings = headings.filter((heading, index) => {
    const priorHeading = headings[index - 1];
    const isFirstPageTableOfContents =
      abstractOnFirstPage !== undefined &&
      heading.page === 1 &&
      heading.lineIndex > abstractOnFirstPage.lineIndex;
    return (
      heading.lineIndex >= firstContentIndex &&
      !isFirstPageTableOfContents &&
      !/^(sections|key points|check for updates|review article|original article|box \d+)$/i.test(
        heading.text,
      ) &&
      !/^box \d+$/i.test(priorHeading?.text ?? "")
    );
  });

  for (let index = 0; index < topLevelHeadings.length; index += 1) {
    const heading = topLevelHeadings[index];
    const nextHeading = topLevelHeadings[index + 1];
    if (heading === undefined) {
      continue;
    }
    const endIndex = nextHeading?.lineIndex ?? lines.length;
    const finalLine = lines[lines.length - 1];
    const endPage = nextHeading?.page ?? finalLine?.page ?? heading.page;
    const section: Section = {
      heading: heading.text,
      page: heading.page,
      endPage,
      characters: charactersBetween(lines, heading.lineIndex, endIndex),
    };
    if (REFERENCE_SECTION_NAMES.test(heading.text)) {
      references = section;
    } else {
      sections.push(section);
    }
  }

  return { sections, references };
}

function findMethodsSubsections(lines: TextLine[], headings: HeadingLine[]): PageReference[] {
  const methodsHeading = headings.find((heading) => METHOD_SECTION_NAMES.test(heading.text));
  if (methodsHeading === undefined) {
    return [];
  }
  const nextTopLevel = headings.find((heading) => heading.lineIndex > methodsHeading.lineIndex);
  const endIndex = nextTopLevel?.lineIndex ?? lines.length;
  const subsections: PageReference[] = [];
  for (const heading of headings) {
    if (heading.lineIndex > methodsHeading.lineIndex && heading.lineIndex < endIndex) {
      subsections.push({ label: heading.text, page: heading.page });
    }
  }
  return deduplicateReferences(subsections);
}

function deduplicateReferences(references: PageReference[]): PageReference[] {
  const unique = new Map<string, PageReference>();
  for (const reference of references) {
    const key = `${reference.label.toLowerCase()}-${reference.page}`;
    if (!unique.has(key)) {
      unique.set(key, reference);
    }
  }
  const result = [...unique.values()];
  return result;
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
  return deduplicateReferences(captions);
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

function findYear(lines: TextLine[]): number | undefined {
  const firstPageLines = lines.filter((line) => line.page <= 2).slice(0, 80);
  for (const line of firstPageLines) {
    if (/\b(volume|issue|published|posted|online)\b/i.test(line.text)) {
      const match = line.text.match(/\b(19\d{2}|20\d{2})\b/);
      if (match?.[1] !== undefined) {
        return Number.parseInt(match[1], 10);
      }
    }
  }
  for (const line of firstPageLines) {
    if (/\bdoi\b/i.test(line.text)) {
      continue;
    }
    const match = line.text.match(/\b(19\d{2}|20\d{2})\b/);
    if (match?.[1] !== undefined) {
      return Number.parseInt(match[1], 10);
    }
  }
  return undefined;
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

function findJournal(lines: TextLine[]): string | undefined {
  for (const line of lines.filter((candidate) => candidate.page === 1).slice(0, 30)) {
    const doiIndex = line.text.search(/\b(?:doi|https?:\/\/doi\.org)\b/i);
    if (doiIndex <= 0) {
      continue;
    }
    const candidate = line.text
      .slice(0, doiIndex)
      .replace(/[;,:\s]+$/, "")
      .trim();
    if (/^[A-Za-z][A-Za-z .-]{2,80}$/.test(candidate)) {
      return candidate.replace(/\s+preprint$/i, "");
    }
  }
  for (const line of lines.filter((candidate) => candidate.page === 1).slice(0, 30)) {
    const match = line.text.match(
      /^(nature reviews [a-z -]+|nature [a-z -]+|biorxiv)(?:\s+preprint)?$/i,
    );
    if (match?.[1] !== undefined) {
      return match[1];
    }
  }
  return undefined;
}

function findArticleType(lines: TextLine[]): { type: ArticleType; evidence?: PageReference } {
  const earlyLines = lines.filter((line) => line.page <= 2).slice(0, 100);
  for (const line of earlyLines) {
    if (/^(systematic review|review article|review)$/i.test(line.text.trim())) {
      return { type: "Review", evidence: { label: line.text, page: line.page } };
    }
    if (/^(research letter|letter|letter to the editor|correspondence)$/i.test(line.text.trim())) {
      return { type: "Letter / correspondence", evidence: { label: line.text, page: line.page } };
    }
    if (/\boriginal article\b|\bresearch article\b/i.test(line.text)) {
      return { type: "Research article", evidence: { label: line.text, page: line.page } };
    }
  }
  const hasMethods = lines.some((line) => METHOD_SECTION_NAMES.test(cleanHeading(line.text)));
  const hasResults = lines.some((line) =>
    /^results?( and discussion)?$/i.test(cleanHeading(line.text)),
  );
  if (hasMethods && hasResults) {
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
  for (const line of lines.filter((candidate) => candidate.page <= 2)) {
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
  const firstPageText = lines
    .filter((candidate) => candidate.page === 1)
    .slice(0, 40)
    .map((candidate) => candidate.text)
    .join(" ");
  if (/\bcorresponding author\b/i.test(firstPageText)) {
    const marker = firstPageText.match(/([A-Z][A-Za-z.'-]+\s+[A-Z][A-Za-z.'-]+)\d*\s*\*/);
    if (marker?.[1] !== undefined) {
      authors.push({ name: marker[1], page: 1 });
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

function findTitle(lines: TextLine[], metadataTitle: string | undefined): string | undefined {
  if (metadataTitle !== undefined && normalizedText(metadataTitle).length > 0) {
    return normalizedText(metadataTitle);
  }
  const candidate = lines.find(
    (line) => line.page === 1 && line.text.length > 20 && line.text.length < 220,
  );
  const title = candidate?.text;
  return title;
}

/**
 * Returns conservative facts from selectable PDF text. Page layout reconstruction belongs to the
 * PDF adapter, which passes lines in reading order to this pure function.
 */
export function analyzePaper(pdf: PdfText): PaperReport {
  const lines = readableLines(pdf);
  const headings = findHeadings(lines);
  const { sections, references } = buildSections(lines, headings);
  const figures = findCaptions(lines, "Figure");
  const tables = findCaptions(lines, "Table");
  const studySites = findStudySites(lines);
  const articleType = findArticleType(lines);
  const totalCharacters = charactersBetween(lines, 0, lines.length);
  const report: PaperReport = {
    title: findTitle(lines, pdf.metadata.title),
    journal: findJournal(lines),
    doi: findDoi(lines, pdf.metadata.doi),
    pmid: findPmid(lines),
    issns: findIssns(lines),
    year: findYear(lines),
    articleType: articleType.type,
    articleTypeEvidence: articleType.evidence,
    pageCount: pdf.pageCount,
    textlessPages: pdf.textlessPages,
    totalCharacters,
    sections,
    references,
    methodsSubsections: findMethodsSubsections(lines, headings),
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
