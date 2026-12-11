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

function normalizeJournalTitle(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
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

function uniqueRecords(records: JournalRecord[]): JournalRecord[] {
  return [...new Map(records.map((record) => [record.id, record])).values()];
}

export function findJournalMetric(
  catalog: JournalMetricCatalog,
  report: JournalIdentity,
): JournalMetric | undefined {
  const queryIssns = new Set(
    report.issns.map(normalizeIssn).filter((issn): issn is string => issn !== undefined),
  );
  if (queryIssns.size > 0) {
    const matches = uniqueRecords(
      catalog.journals.filter((record) => record.issns.some((issn) => queryIssns.has(issn))),
    );
    return matches.length === 1 ? toMetric(catalog, matches[0]!) : undefined;
  }

  if (report.journal === undefined) {
    return undefined;
  }
  const normalizedTitle = normalizeJournalTitle(report.journal);
  if (normalizedTitle.length === 0) {
    return undefined;
  }
  const matches = uniqueRecords(
    catalog.journals.filter((record) => normalizeJournalTitle(record.title) === normalizedTitle),
  );
  return matches.length === 1 ? toMetric(catalog, matches[0]!) : undefined;
}
