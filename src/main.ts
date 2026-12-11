import { analyzePaper } from "./analyze_paper.js";
import { findJournalMetric, loadJournalMetrics } from "./journal_metrics.js";
import type { JournalMetricCatalog } from "./journal_metrics.js";
import type { PaperReport } from "./paper_report.js";
import { describePdfError, extractPdfText } from "./pdf_text.js";
import { renderJournalMetric, renderReport } from "./render_report.js";

function requiredElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!(element instanceof HTMLElement)) {
    throw new Error(`Expected #${id} in the page.`);
  }
  return element as T;
}

function selectedPdf(input: HTMLInputElement): File | undefined {
  const file = input.files?.item(0);
  if (file === null || file === undefined) {
    return undefined;
  }
  return file;
}

function isPdfFile(file: File): boolean {
  return file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
}

function setStatus(status: HTMLElement, message: string): void {
  status.textContent = message;
}

function setReportVisible(report: HTMLElement, visible: boolean): void {
  report.hidden = !visible;
  if (!visible) {
    report.replaceChildren();
  }
}

function updateCitation(container: HTMLElement, paper: PaperReport): void {
  const details = container.querySelector("details");
  const focused = document.activeElement;
  const selector = focused?.tagName === "SUMMARY" ? "summary" : "a";
  const focusedHref = focused instanceof HTMLAnchorElement ? focused.href : undefined;
  const restoreFocus = container.contains(focused);

  renderReport(container, paper);
  const newDetails = container.querySelector("details");
  if (newDetails !== null) {
    newDetails.open = details?.open ?? false;
  }
  if (restoreFocus) {
    const replacement = Array.from(container.querySelectorAll<HTMLElement>(selector)).find(
      (element) =>
        selector === "summary" ||
        (element instanceof HTMLAnchorElement && element.href === focusedHref),
    );
    replacement?.focus({ preventScroll: true });
  }
}

function setupTheme(): void {
  const scheme = requiredElement<HTMLMetaElement>("color-scheme");
  const picker = requiredElement<HTMLSelectElement>("theme");
  picker.value = scheme.content;
  picker.addEventListener("change", () => {
    scheme.content = picker.value;
    try {
      if (picker.value === "light dark") {
        localStorage.removeItem("paper-snapshot-theme");
      } else {
        localStorage.setItem("paper-snapshot-theme", picker.value);
      }
    } catch {
      // The current page still uses the selected theme without storage.
    }
  });
}

function setupAnalysis(): void {
  setupTheme();
  const form = requiredElement<HTMLFormElement>("pdf-form");
  const fileInput = requiredElement<HTMLInputElement>("pdf-file");
  const status = requiredElement<HTMLElement>("analysis-status");
  const reportContainer = requiredElement<HTMLElement>("paper-report");
  const submitButton = form.querySelector('button[type="submit"]');
  let activeController: AbortController | undefined;
  let activeRun = 0;
  let catalog: JournalMetricCatalog | undefined;
  let catalogRequest: Promise<JournalMetricCatalog | undefined> | undefined;

  async function readCatalog(): Promise<JournalMetricCatalog | undefined> {
    try {
      catalog = await loadJournalMetrics();
      return catalog;
    } catch {
      // A missing catalog leaves the PDF-only citation in place.
      return undefined;
    } finally {
      catalogRequest = undefined;
    }
  }

  function resetForNewFile(): void {
    activeController?.abort();
    activeController = undefined;
    activeRun += 1;
    delete status.dataset.catalogPending;
    setReportVisible(reportContainer, false);
    setStatus(status, "");
    if (submitButton instanceof HTMLButtonElement) {
      submitButton.disabled = false;
    }
  }

  fileInput.addEventListener("change", resetForNewFile);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const file = selectedPdf(fileInput);
    if (file === undefined) {
      setReportVisible(reportContainer, false);
      setStatus(status, "Choose a PDF before analyzing it.");
      return;
    }
    if (!isPdfFile(file)) {
      setReportVisible(reportContainer, false);
      setStatus(status, "Choose a PDF file, not an image or another document type.");
      return;
    }

    activeController?.abort();
    const controller = new AbortController();
    activeController = controller;
    activeRun += 1;
    const run = activeRun;
    delete status.dataset.catalogPending;
    setReportVisible(reportContainer, false);
    if (submitButton instanceof HTMLButtonElement) {
      submitButton.disabled = true;
    }
    setStatus(status, "Reading PDF...");

    void analyzeSelectedFile(file, controller, run);
  });

  async function analyzeSelectedFile(
    file: File,
    controller: AbortController,
    run: number,
  ): Promise<void> {
    const isCurrent = (): boolean => activeRun === run && activeController === controller;

    try {
      const pdf = await extractPdfText(file, controller.signal, (completed, total) => {
        if (isCurrent()) {
          setStatus(status, `Reading page ${completed} of ${total}...`);
        }
      });
      if (!isCurrent()) {
        return;
      }
      setStatus(status, "Summarizing paper...");
      const paper = analyzePaper(pdf, catalog);
      const hasText = pdf.lines.length > 0;
      const metric = catalog === undefined ? undefined : findJournalMetric(catalog, paper);
      if (hasText && catalog === undefined) {
        status.dataset.catalogPending = "";
      }
      renderReport(reportContainer, paper, metric);
      setReportVisible(reportContainer, true);
      setStatus(
        status,
        hasText
          ? "Analysis complete. This PDF stayed in your browser."
          : "No selectable text was found. Showing the PDF page count; choose a text-readable copy for a paper summary.",
      );
      if (hasText && catalog === undefined) {
        catalogRequest ??= readCatalog();
        void catalogRequest.then((loaded) => {
          if (activeRun !== run) {
            return;
          }
          delete status.dataset.catalogPending;
          if (loaded !== undefined) {
            const enriched = analyzePaper(pdf, loaded);
            if (
              enriched.journal !== paper.journal ||
              enriched.year !== paper.year ||
              enriched.title !== paper.title
            ) {
              updateCitation(reportContainer, enriched);
            }
            const enrichedMetric = findJournalMetric(loaded, enriched);
            if (enrichedMetric !== undefined) {
              renderJournalMetric(reportContainer, enrichedMetric);
            }
          }
        });
      }
    } catch (error: unknown) {
      if (!isCurrent() || controller.signal.aborted) {
        return;
      }
      setReportVisible(reportContainer, false);
      setStatus(status, describePdfError(error));
    } finally {
      if (isCurrent()) {
        activeController = undefined;
        if (submitButton instanceof HTMLButtonElement) {
          submitButton.disabled = false;
        }
      }
    }
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", setupAnalysis, { once: true });
} else {
  setupAnalysis();
}
