#!/usr/bin/env node
// Build the browser-sized journal metric catalog from OpenAlex's public Sources snapshot.

import { createWriteStream } from "node:fs";
import { mkdir, rename, rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { Readable } from "node:stream";
import { createGunzip } from "node:zlib";
import { pipeline } from "node:stream/promises";

const manifestUrl = "https://openalex.s3.amazonaws.com/data/jsonl/sources/manifest.json";
const citationSource = "OpenAlex Sources: 2yr_mean_citedness";
const outputPath = resolve("data/journal_metrics.json");
const temporaryPath = `${outputPath}.tmp`;

function sourceUrlFromS3Url(s3Url) {
  if (!s3Url.startsWith("s3://openalex/")) {
    throw new Error(`Unexpected OpenAlex source URL: ${s3Url}`);
  }
  return `https://openalex.s3.amazonaws.com/${s3Url.slice("s3://openalex/".length)}`;
}

function normalizeIssn(value) {
  const compact = value.replaceAll("-", "").toUpperCase();
  return /^\d{7}[\dX]$/.test(compact) ? compact : undefined;
}

function getMetric(record, snapshotDate) {
  const value = record.summary_stats?.["2yr_mean_citedness"];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return undefined;
  }
  const year = Number.parseInt(snapshotDate.slice(0, 4), 10) - 1;
  if (!Number.isInteger(year)) {
    return undefined;
  }
  const citedPublicationYears = new Set([year - 1, year - 2]);
  const hasDenominator =
    Array.isArray(record.counts_by_year) &&
    record.counts_by_year.some(
      (count) =>
        citedPublicationYears.has(count.year) &&
        typeof count.works_count === "number" &&
        count.works_count > 0,
    );
  return hasDenominator ? value : undefined;
}

function journalFromRecord(record, snapshotDate) {
  if (
    record.type !== "journal" ||
    typeof record.display_name !== "string" ||
    typeof record.id !== "string"
  )
    return undefined;
  const sourceId = record.id.split("/").at(-1);
  if (sourceId === undefined || !/^S\d+$/.test(sourceId)) return undefined;
  const issns = Array.isArray(record.issn)
    ? [...new Set(record.issn.map(normalizeIssn).filter(Boolean))]
    : [];
  const value = getMetric(record, snapshotDate);
  return record.display_name.trim().length > 0 && value !== undefined
    ? { id: sourceId, title: record.display_name, issns, value }
    : undefined;
}

function escapeNonLatin1Json(json) {
  return json.replace(
    /[\u0100-\uFFFF]/g,
    (unit) => `\\u${unit.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
}

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Could not fetch ${url}: ${response.status}`);
  }
  return response.json();
}

async function main() {
  const manifest = await fetchJson(manifestUrl);
  if (typeof manifest.date !== "string" || !Array.isArray(manifest.files)) {
    throw new Error("OpenAlex Sources manifest has an unsupported format.");
  }
  const snapshotDate = manifest.date;
  const journals = [];
  for (const [index, file] of manifest.files.entries()) {
    if (typeof file?.url !== "string") {
      throw new Error("OpenAlex Sources manifest includes a file without a URL.");
    }
    const response = await fetch(sourceUrlFromS3Url(file.url));
    if (!response.ok || response.body === null) {
      throw new Error(`Could not fetch Sources file ${index + 1}: ${response.status}`);
    }
    let remainder = "";
    const textStream = Readable.fromWeb(response.body).pipe(createGunzip());
    textStream.setEncoding("utf8");
    for await (const chunk of textStream) {
      const lines = `${remainder}${chunk}`.split("\n");
      remainder = lines.pop() ?? "";
      for (const line of lines) {
        if (line.length === 0) continue;
        const journal = journalFromRecord(JSON.parse(line), snapshotDate);
        if (journal !== undefined) journals.push(journal);
      }
    }
    if (remainder.length > 0) {
      const journal = journalFromRecord(JSON.parse(remainder), snapshotDate);
      if (journal !== undefined) journals.push(journal);
    }
    process.stderr.write(`Read ${index + 1}/${manifest.files.length} Sources files\n`);
  }
  journals.sort((a, b) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
  await mkdir(dirname(outputPath), { recursive: true });
  await rm(temporaryPath, { force: true });
  await pipeline(
    Readable.from([
      `${escapeNonLatin1Json(JSON.stringify({ citationSource, snapshotDate, citationYear: Number.parseInt(snapshotDate.slice(0, 4), 10) - 1, journals }))}\n`,
    ]),
    createWriteStream(temporaryPath),
  );
  await rename(temporaryPath, outputPath);
  process.stdout.write(`Wrote ${journals.length} journals to ${outputPath}\n`);
}

await main();
