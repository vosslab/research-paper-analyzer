/* Record independent PDF catalog page counts for a private corpus manifest. */
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const CONCURRENCY = 12;

function usage() {
  return "Usage: node devel/count_corpus_pdf_pages.mjs <manifest.txt> <page-reference.json>";
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function nonblankLines(value) {
  return value
    .toString("utf8")
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0);
}

function failureReason(error) {
  const status = Number.isInteger(error?.code) ? " (exit status " + error.code + ")" : "";
  return "pdfinfo could not determine the PDF catalog page count" + status + ".";
}

async function pageCount(file) {
  try {
    const { stdout } = await execFileAsync("pdfinfo", [file], {
      encoding: "utf8",
      maxBuffer: 1_000_000,
      timeout: 30_000,
    });
    const match = stdout.match(/^Pages:\s*(\d+)\s*$/m);
    const pages = match?.[1] === undefined ? Number.NaN : Number.parseInt(match[1], 10);
    if (!Number.isSafeInteger(pages) || pages < 1) {
      return { pages: null, reason: "pdfinfo did not return a positive PDF catalog page count." };
    }
    return { pages };
  } catch (error) {
    return { pages: null, reason: failureReason(error) };
  }
}

async function mapWithConcurrency(values, mapper) {
  const results = Array.from({ length: values.length });
  let nextIndex = 0;
  async function worker() {
    while (nextIndex < values.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await mapper(values[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, values.length) }, worker));
  return results;
}

async function main() {
  const [manifestPath, outputPath] = process.argv.slice(2);
  if (manifestPath === undefined || outputPath === undefined || process.argv.length !== 4) {
    throw new Error(usage());
  }
  const manifest = await readFile(manifestPath);
  const files = nonblankLines(manifest);
  const checks = await mapWithConcurrency(files, async (file, offset) => {
    const count = await pageCount(file);
    return { index: offset + 1, ...count };
  });
  const result = {
    schemaVersion: 1,
    manifestSha256: sha256(manifest),
    tool: {
      name: "pdfinfo",
      interpretation: "PDF catalog page count. This is independent of printed page numbering.",
      concurrency: CONCURRENCY,
    },
    checks,
  };
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, JSON.stringify(result, null, 2) + "\n", "utf8");
  process.stdout.write(
    "Wrote " + checks.length + " independent PDF page counts to " + outputPath + "\n",
  );
}

main().catch((error) => {
  process.stderr.write(String(error.message) + "\n");
  process.exitCode = 1;
});
