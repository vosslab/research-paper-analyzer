export type TextLine = {
  page: number;
  text: string;
  x: number;
  y: number;
  size: number;
  fontName?: string;
};

export type DocumentMetadata = {
  title?: string;
  doi?: string;
};

export type PdfText = {
  pageCount: number;
  textlessPages: number[];
  lines: TextLine[];
  metadata: DocumentMetadata;
};

export type Section = {
  heading: string;
  page: number;
  endPage: number;
  characters: number;
  subsections: PageReference[];
};

export type PageReference = {
  label: string;
  page: number;
};

export type CorrespondingAuthor = {
  name: string;
  page: number;
  affiliation?: string;
};

export type AffiliationLocation = {
  label: string;
  source: "corresponding-author" | "affiliation-country" | "affiliation-region";
};

export const additionalArticleTypes = [
  "Communication",
  "Short communication",
  "Brief communication",
  "Rapid communication",
  "Accelerated communication",
  "Technical note",
  "Technical report",
  "Technical advance",
  "Methodology article",
  "Short report",
  "Editorial",
  "Perspective",
  "Primer",
  "Commentary",
  "Addendum",
  "Meeting abstract",
  "Study protocol",
  "Ways & Means",
  "Insight",
  "Book chapter",
  "Supplement",
] as const;

export type ArticleType =
  | "Research article"
  | "Likely research article"
  | "Review"
  | "Letter / correspondence"
  | "Thesis / dissertation"
  | "Book"
  | (typeof additionalArticleTypes)[number]
  | "Undetermined";

export type PaperReport = {
  title?: string;
  journal?: string;
  year?: number;
  doi?: string;
  pmid?: string;
  issns: string[];
  articleType: ArticleType;
  articleTypeEvidence?: PageReference;
  preprintEvidence?: PageReference;
  pageCount: number;
  textlessPages: number[];
  totalCharacters: number;
  sections: Section[];
  auxiliarySections?: Section[];
  references?: Section;
  readingClue?: PageReference & { kind: "Variation" | "Sample size" | "Comparison" };
  figures: PageReference[];
  tables: PageReference[];
  correspondingAuthors: CorrespondingAuthor[];
  affiliationCountries: string[];
  affiliationLocation?: AffiliationLocation;
  studySites: string[];
  studySiteEvidence: PageReference[];
  originalDataEvidence?: PageReference;
};
