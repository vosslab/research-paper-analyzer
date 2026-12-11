const METHODS =
  /^(?:methods?(?: summary)?|(?:materials?|patients?|subjects?)\s+(?:and|&)\s+methods|experimental methods|experimental(?:\s+[\p{L}\p{N}-]+){0,2}\s+procedures|procedures(?:\s+and\s+results)?|online methods|methodology)$/iu;
const SUPPLEMENT =
  /^(?:supplement(?:ary|al)?(?:\s+(?:materials?|information|data))?(?:\s+for\s+online\s+only)?|supporting information)$/i;

export function isMethodsHeading(heading) {
  return typeof heading === "string" && METHODS.test(heading);
}

export function isSupplementEntry(entry) {
  if (typeof entry !== "string") return false;
  const title = entry
    .replace(/^outside the chart:\s*/i, "")
    .split(",", 1)[0]
    .trim();
  return SUPPLEMENT.test(title);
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
