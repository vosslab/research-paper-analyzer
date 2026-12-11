import {
  isMethodsHeading as isMethodsLabel,
  isSupplementarySection,
} from "../src/paper_sections.ts";

export function isMethodsHeading(heading) {
  return typeof heading === "string" && isMethodsLabel(heading);
}

export function isSupplementEntry(entry) {
  if (typeof entry !== "string") return false;
  const title = entry
    .replace(/^outside the chart:\s*/i, "")
    .split(",", 1)[0]
    .trim();
  return isSupplementarySection(title);
}

export function hasMethodsHeading(result) {
  return (
    Array.isArray(result?.sections) &&
    result.sections.some((section) => isMethodsHeading(section?.heading))
  );
}

export function hasSupplement(result) {
  return (
    Array.isArray(result?.details?.outsideChart) &&
    result.details.outsideChart.some(isSupplementEntry)
  );
}
