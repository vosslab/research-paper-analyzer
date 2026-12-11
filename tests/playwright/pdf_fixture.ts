/// <reference types="node" />

import { Buffer } from "node:buffer";

/** Build a deliberately small, deterministic text PDF for browser smoke tests. */
export function makePaperPdf(
  title: string,
  figureLabel = "Figure 1",
  includeArticleLabel = true,
  citationLine = "Journal of Browser Biology doi: 10.1234/browser.2026.001",
): Buffer {
  const escapePdfText = (text: string): string =>
    text.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const lines = [
    title,
    citationLine,
    "2026",
    ...(includeArticleLabel ? ["RESEARCH ARTICLE"] : []),
    "ABSTRACT",
    "The authors report measurements from a controlled experiment.",
    "METHODS",
    "Measurement procedures",
    "Procedures measured growth in samples collected in Canada.",
    "RESULTS",
    `${figureLabel}. Measurements from the authors' experiment.`,
    "Table 1. Summary of measurements.",
    "Correspondence: Ada Lovelace, University of Toronto, Canada.",
    "REFERENCES",
    "1. Example reference.",
  ];
  const stream = ["BT", "/F1 12 Tf", "72 760 Td"];
  lines.forEach((line, index) => {
    if (index > 0) stream.push("0 -36 Td");
    if (index === 0) stream.push("/F1 20 Tf");
    if (index === 1) stream.push("/F1 12 Tf");
    if (line === "METHODS") stream.push("/F2 12 Tf");
    if (line === "Procedures measured growth in samples collected in Canada.") {
      stream.push("/F1 12 Tf");
    }
    stream.push(`(${escapePdfText(line)}) Tj`);
  });
  stream.push("ET");
  const content = stream.join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R /F2 7 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Title (${escapePdfText(title)}) >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, "latin1");
}

/** Build a single-page PDF whose page catalog remains readable without selectable text. */
export function makeImageOnlyPdf(): Buffer {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, "latin1");
}
