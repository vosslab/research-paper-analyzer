import { GlobalWorkerOptions, getDocument } from "pdfjs-dist";

import type { DocumentMetadata, PdfText, TextLine } from "./paper_report.js";

type PdfTextItem = {
  str: string;
  transform: unknown[];
  width: unknown;
  height: unknown;
  hasEOL: unknown;
  fontName: unknown;
};

let workerConfigured = false;

function isPdfTextItem(value: unknown): value is PdfTextItem {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const item = value as Record<string, unknown>;
  return (
    typeof item["str"] === "string" &&
    Array.isArray(item["transform"]) &&
    "width" in item &&
    "height" in item &&
    "hasEOL" in item
  );
}

function numberAt(values: unknown[], index: number): number {
  const value = values[index];
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function horizontalEnd(item: PdfTextItem, x: number): number {
  // Vertical text has no useful horizontal advance in its PDF transform. Its
  // reported width follows the vertical axis, so applying it here would make
  // unrelated content appear to overlap.
  if (Math.abs(numberAt(item.transform, 0)) === 0) {
    return x;
  }
  const width = typeof item.width === "number" && Number.isFinite(item.width) ? item.width : 0;
  return x + Math.max(width, 0);
}

function metadataString(info: object, property: string): string | undefined {
  if (!Object.prototype.hasOwnProperty.call(info, property)) {
    return undefined;
  }

  const value = Reflect.get(info, property);
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmedValue = value.trim();
  return trimmedValue.length > 0 ? trimmedValue : undefined;
}

function readDocumentMetadata(info: object): DocumentMetadata {
  const title = metadataString(info, "Title");
  const doiSource = [title, metadataString(info, "Subject"), metadataString(info, "Keywords")]
    .filter((value): value is string => value !== undefined)
    .join(" ");
  const doiMatch = doiSource.match(/10\.\d{4,9}\/[\w.()/:;-]+/i);
  const doi = doiMatch?.[0];
  return { title, doi };
}

function configureWorker(): void {
  if (workerConfigured) {
    return;
  }

  GlobalWorkerOptions.workerSrc = new URL("pdf.worker.min.mjs", document.baseURI).toString();
  workerConfigured = true;
}

function orderPageLines(lines: TextLine[], pageWidth: number): TextLine[] {
  const columnBoundary = pageWidth * 0.5;
  const leftColumnLines = lines.filter((line) => line.x < columnBoundary);
  const rightColumnLines = lines.filter((line) => line.x >= columnBoundary);
  const readableLeftLines = leftColumnLines.filter((line) => line.text.length >= 20);
  const readableRightLines = rightColumnLines.filter((line) => line.text.length >= 20);
  const verticalSpan = (columnLines: TextLine[]): number => {
    const positions = columnLines.map((line) => line.y);
    return Math.max(...positions) - Math.min(...positions);
  };

  if (
    readableLeftLines.length < 8 ||
    readableRightLines.length < 8 ||
    verticalSpan(readableLeftLines) < 100 ||
    verticalSpan(readableRightLines) < 100
  ) {
    return lines;
  }

  const visualOrder = (first: TextLine, second: TextLine): number => {
    if (Math.abs(first.y - second.y) > 1.5) {
      return second.y - first.y;
    }
    return first.x - second.x;
  };
  leftColumnLines.sort(visualOrder);
  rightColumnLines.sort(visualOrder);
  return [...leftColumnLines, ...rightColumnLines];
}

export function collectTextLines(page: number, pageWidth: number, items: unknown[]): TextLine[] {
  const lines: TextLine[] = [];
  let openLine: TextLine | undefined;
  let previousX = 0;
  let previousEndX = 0;

  for (const item of items) {
    if (!isPdfTextItem(item)) {
      continue;
    }

    const text = item.str.trim();
    if (text.length === 0) {
      continue;
    }

    const x = numberAt(item.transform, 4);
    const y = numberAt(item.transform, 5);
    const transformSize = Math.abs(numberAt(item.transform, 0));
    const height = typeof item.height === "number" ? item.height : 0;
    const size = height > 0 ? height : transformSize;
    const fontName = typeof item.fontName === "string" ? item.fontName : undefined;
    const columnGap = Math.max(size * 4, pageWidth * 0.07);
    const startsSeparateColumn = x - previousEndX > columnGap;
    if (
      openLine !== undefined &&
      Math.abs(openLine.y - y) < 1.5 &&
      x >= previousX &&
      !startsSeparateColumn
    ) {
      openLine.text = `${openLine.text} ${text}`;
      openLine.size = Math.max(openLine.size, size);
    } else {
      openLine = { page, text, x, y, size, fontName };
      lines.push(openLine);
    }

    previousX = x;
    previousEndX = horizontalEnd(item, x);
    if (item.hasEOL === true) {
      openLine = undefined;
    }
  }

  return orderPageLines(lines, pageWidth);
}

function abortError(): DOMException {
  return new DOMException("PDF analysis was replaced by another file.", "AbortError");
}

export function describePdfError(error: unknown): string {
  if (error instanceof DOMException && error.name === "AbortError") {
    return "Analysis stopped because another file was selected.";
  }

  if (error instanceof Error) {
    if (error.name === "PasswordException") {
      return "This PDF is password protected. Open an accessible copy before analyzing it.";
    }
    if (error.name === "InvalidPDFException") {
      return "This file is not a readable PDF. Choose the complete article PDF.";
    }
  }

  return "This PDF could not be read. Try another complete, selectable-text copy.";
}

export async function extractPdfText(
  file: File,
  signal?: AbortSignal,
  onProgress?: (completedPages: number, totalPages: number) => void,
): Promise<PdfText> {
  if (signal?.aborted) {
    throw abortError();
  }

  configureWorker();
  const data = new Uint8Array(await file.arrayBuffer());
  if (signal?.aborted) {
    throw abortError();
  }

  const loadingTask = getDocument({ data });
  const cancelLoading = (): void => {
    void loadingTask.destroy();
  };
  signal?.addEventListener("abort", cancelLoading, { once: true });

  try {
    const pdfDocument = await loadingTask.promise;
    const metadata = await pdfDocument.getMetadata();
    const lines: TextLine[] = [];
    const textlessPages: number[] = [];

    for (let pageNumber = 1; pageNumber <= pdfDocument.numPages; pageNumber += 1) {
      if (signal?.aborted) {
        throw abortError();
      }

      const page = await pdfDocument.getPage(pageNumber);
      const textContent = await page.getTextContent();
      const pageWidth = page.getViewport({ scale: 1 }).width;
      const pageLines = collectTextLines(pageNumber, pageWidth, textContent.items);
      if (pageLines.length === 0) {
        textlessPages.push(pageNumber);
      }
      lines.push(...pageLines);
      onProgress?.(pageNumber, pdfDocument.numPages);
      page.cleanup();
    }

    const result: PdfText = {
      pageCount: pdfDocument.numPages,
      textlessPages,
      lines,
      metadata: readDocumentMetadata(metadata.info),
    };
    return result;
  } finally {
    signal?.removeEventListener("abort", cancelLoading);
    await loadingTask.destroy();
  }
}
