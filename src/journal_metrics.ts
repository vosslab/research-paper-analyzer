export type JournalMetric = {
  value: number;
  year: number;
  snapshotDate: string;
  url: string;
};

type JournalRecord = {
  id: string;
  title: string;
  issns: string[];
  value: number;
};

export type JournalMetricCatalog = {
  citationSource: string;
  snapshotDate: string;
  citationYear: number;
  journals: JournalRecord[];
};

type JournalIdentity = {
  journal?: string;
  issns: string[];
};

function normalizeIssn(value: string): string | undefined {
  const compact = value.replace(/-/g, "").toUpperCase();
  if (!/^\d{7}[\dX]$/.test(compact)) {
    return undefined;
  }
  return compact;
}

export function normalizeJournalTitle(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function isFiniteMetricValue(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isJournalRecord(value: unknown): value is JournalRecord {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate["id"] === "string" &&
    typeof candidate["title"] === "string" &&
    isFiniteMetricValue(candidate["value"]) &&
    Array.isArray(candidate["issns"]) &&
    candidate["issns"].every((issn) => typeof issn === "string")
  );
}

function toMetric(catalog: JournalMetricCatalog, record: JournalRecord): JournalMetric {
  return {
    value: record.value,
    year: catalog.citationYear,
    snapshotDate: catalog.snapshotDate,
    url: `https://openalex.org/${record.id}`,
  };
}

function isCatalog(value: unknown): value is JournalMetricCatalog {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate["citationSource"] === "string" &&
    typeof candidate["snapshotDate"] === "string" &&
    typeof candidate["citationYear"] === "number" &&
    Array.isArray(candidate["journals"]) &&
    candidate["journals"].every(isJournalRecord)
  );
}

export async function loadJournalMetrics(signal?: AbortSignal): Promise<JournalMetricCatalog> {
  const response = await fetch(new URL("./journal_metrics.json", import.meta.url), { signal });
  if (!response.ok) {
    throw new Error(`Journal metrics could not be loaded (${response.status}).`);
  }
  const payload: unknown = await response.json();
  if (!isCatalog(payload)) {
    throw new Error("Journal metrics file has an unsupported format.");
  }
  return payload;
}

type JournalIndex = {
  titles: Map<string, JournalRecord | null>;
  issns: Map<string, JournalRecord | null>;
};

const catalogIndexes = new WeakMap<JournalMetricCatalog, JournalIndex>();

function indexRecord(
  index: Map<string, JournalRecord | null>,
  key: string,
  record: JournalRecord,
): void {
  const found = index.get(key);
  index.set(key, found === undefined || found?.id === record.id ? record : null);
}

function journalIndex(catalog: JournalMetricCatalog): JournalIndex {
  const cached = catalogIndexes.get(catalog);
  if (cached !== undefined) {
    return cached;
  }
  const index: JournalIndex = { titles: new Map(), issns: new Map() };
  for (const record of catalog.journals) {
    indexRecord(index.titles, normalizeJournalTitle(record.title), record);
    for (const issn of record.issns) {
      const key = normalizeIssn(issn);
      if (key !== undefined) {
        indexRecord(index.issns, key, record);
      }
    }
  }
  catalogIndexes.set(catalog, index);
  return index;
}

export function journalByTitle(
  catalog: JournalMetricCatalog,
  title: string,
): JournalRecord | undefined {
  const key = normalizeJournalTitle(title);
  return key === "" ? undefined : (journalIndex(catalog).titles.get(key) ?? undefined);
}

export function journalByIssns(
  catalog: JournalMetricCatalog,
  issns: string[],
): JournalRecord | undefined {
  const index = journalIndex(catalog).issns;
  let record: JournalRecord | undefined;
  for (const issn of issns) {
    const key = normalizeIssn(issn);
    const matched = key === undefined ? undefined : index.get(key);
    if (
      matched === null ||
      (matched !== undefined && record !== undefined && matched.id !== record.id)
    ) {
      return undefined;
    }
    record ??= matched;
  }
  return record;
}

export function findJournalMetric(
  catalog: JournalMetricCatalog,
  report: JournalIdentity,
): JournalMetric | undefined {
  const record = report.issns.some((issn) => normalizeIssn(issn) !== undefined)
    ? journalByIssns(catalog, report.issns)
    : report.journal === undefined
      ? undefined
      : journalByTitle(catalog, report.journal);
  return record === undefined ? undefined : toMetric(catalog, record);
}
