import { analyzePaper } from "./analyze_paper.js";
import { findJournalMetric, loadJournalMetrics } from "./journal_metrics.js";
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

function setupAnalysis(): void {
  const form = requiredElement<HTMLFormElement>("pdf-form");
  const fileInput = requiredElement<HTMLInputElement>("pdf-file");
  const status = requiredElement<HTMLElement>("analysis-status");
  const reportContainer = requiredElement<HTMLElement>("paper-report");
  const submitButton = form.querySelector('button[type="submit"]');
  let activeController: AbortController | undefined;
  let activeRun = 0;

  function resetForNewFile(): void {
    activeController?.abort();
    activeController = undefined;
    activeRun += 1;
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
      if (pdf.lines.length === 0) {
        setStatus(
          status,
          "No selectable text was found. This looks like an image-only scan; choose a text-readable PDF.",
        );
        return;
      }

      setStatus(status, "Summarizing paper...");
      const paper = analyzePaper(pdf);
      if (!isCurrent()) {
        return;
      }

      renderReport(reportContainer, paper);
      setReportVisible(reportContainer, true);
      setStatus(status, "Analysis complete. This PDF stayed in your browser.");
      if (canLookUpJournalMetric(paper)) {
        void addJournalMetric(paper, controller, run);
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

  function canLookUpJournalMetric(paper: ReturnType<typeof analyzePaper>): boolean {
    const hasJournal = paper.journal !== undefined && paper.journal.trim().length > 0;
    const hasIssn = paper.issns.some((issn) => issn.trim().length > 0);
    return hasJournal || hasIssn;
  }

  async function addJournalMetric(
    paper: ReturnType<typeof analyzePaper>,
    controller: AbortController,
    run: number,
  ): Promise<void> {
    try {
      const catalog = await loadJournalMetrics(controller.signal);
      if (activeRun !== run) {
        return;
      }
      const metric = findJournalMetric(catalog, { journal: paper.journal, issns: paper.issns });
      if (metric !== undefined) {
        renderJournalMetric(reportContainer, metric);
      }
    } catch {
      // The paper summary remains useful when the optional local metric file is absent.
    }
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", setupAnalysis, { once: true });
} else {
  setupAnalysis();
}
