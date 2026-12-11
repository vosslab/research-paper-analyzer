import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";

const COLUMNS = [
  "index",
  "file",
  "status",
  "message",
  "title",
  "journal",
  "year",
  "article_type",
  "pages",
  "figures",
  "tables",
  "total_characters",
  "references_characters",
  "section_count",
  "sections",
  "corresponding_authors",
  "affiliation_location",
  "affiliation_countries",
  "study_sites",
  "textless_pages",
  "elapsed_ms",
];

const stringOrNull = (value) => (typeof value === "string" && value !== "" ? value : null);
const numberOrNull = (value) =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
const stringList = (value) =>
  Array.isArray(value) ? value.filter((item) => typeof item === "string") : [];

function detailLists(value) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return {
      outsideChart: [],
      figureCaptions: [],
      tableCaptions: [],
      textlessPageMessage: null,
    };
  }
  return {
    outsideChart: stringList(value.outsideChart),
    figureCaptions: stringList(value.figureCaptions),
    tableCaptions: stringList(value.tableCaptions),
    textlessPageMessage: stringOrNull(value.textlessPageMessage),
  };
}

function sections(value) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) return [];
    const heading = stringOrNull(item.heading);
    return heading === null
      ? []
      : [
          {
            heading,
            characters: numberOrNull(item.characters),
            page: numberOrNull(item.page),
            endPage: numberOrNull(item.endPage),
          },
        ];
  });
}

function result(value, position) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return {
      index: position,
      file: `Row ${position}`,
      status: "error",
      message: "The runner produced an invalid result record.",
      title: null,
      journal: null,
      year: null,
      articleType: null,
      pages: null,
      figures: null,
      tables: null,
      totalCharacters: null,
      referencesCharacters: null,
      sections: [],
      correspondingAuthors: [],
      affiliationLocation: null,
      affiliationCountries: [],
      studySites: [],
      textlessPages: null,
      elapsedMs: null,
      details: detailLists(null),
    };
  }
  return {
    index: numberOrNull(value.index) ?? position,
    file: stringOrNull(value.file) ?? `Row ${position}`,
    status: stringOrNull(value.status) ?? "error",
    message: stringOrNull(value.message),
    title: stringOrNull(value.title),
    journal: stringOrNull(value.journal),
    year: numberOrNull(value.year),
    articleType: stringOrNull(value.articleType),
    pages: numberOrNull(value.pages),
    figures: numberOrNull(value.figures),
    tables: numberOrNull(value.tables),
    totalCharacters: numberOrNull(value.totalCharacters),
    referencesCharacters: numberOrNull(value.referencesCharacters),
    sections: sections(value.sections),
    correspondingAuthors: stringList(value.correspondingAuthors),
    affiliationLocation: stringOrNull(value.affiliationLocation),
    affiliationCountries: stringList(value.affiliationCountries),
    studySites: stringList(value.studySites),
    textlessPages: numberOrNull(value.textlessPages),
    elapsedMs: numberOrNull(value.elapsedMs),
    details: detailLists(value.details),
  };
}

function corpus(value) {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new Error("The result file must contain a JSON object.");
  if (!Array.isArray(value.results))
    throw new Error("The result file must contain a results array.");
  return {
    generatedAt: stringOrNull(value.generatedAt) ?? "Unknown",
    manifestSha256: stringOrNull(value.manifestSha256) ?? "Unknown",
    bundleSha256: stringOrNull(value.bundleSha256) ?? "Unknown",
    elapsedMs: numberOrNull(value.elapsedMs) ?? 0,
    externalRequests: stringList(value.externalRequests),
    results: value.results.map(result),
  };
}

function html(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function csv(value) {
  const text = value === null || value === undefined ? "" : String(value);
  return `"${(/^[\t\r\n ]*[=+@-]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
}

function printable(value) {
  return value === null ? "Unavailable" : new Intl.NumberFormat("en-US").format(value);
}
function duration(milliseconds) {
  const seconds = Math.round(milliseconds / 1000);
  return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} m ${seconds % 60} s`;
}
function text(value) {
  return value === null ? "Unavailable" : String(value);
}
function userMessage(item) {
  const message =
    item.status === "partial" && item.details.textlessPageMessage !== null
      ? item.details.textlessPageMessage
      : item.message;
  return message === null ? null : message.replaceAll(item.file, "this PDF");
}
function displayFile(item, basenames) {
  return basenames ? basename(item.file) : item.file;
}
function articleTypeLabel(value) {
  return value === "Likely research article" ? "Research candidate" : text(value);
}
function sectionText(items) {
  return items.length === 0
    ? "No chart sections detected"
    : items
        .map(
          (item) =>
            `${item.heading}${item.page === null ? "" : ` p. ${item.page}`}${item.characters === null ? "" : ` (${item.characters} characters)`}`,
        )
        .join("; ");
}

function csvFor(data, basenames) {
  const rows = [COLUMNS.map(csv).join(",")];
  for (const item of data.results)
    rows.push(
      [
        item.index,
        displayFile(item, basenames),
        item.status,
        userMessage(item),
        item.title,
        item.journal,
        item.year,
        item.articleType,
        item.pages,
        item.figures,
        item.tables,
        item.totalCharacters,
        item.referencesCharacters,
        item.sections.length,
        sectionText(item.sections),
        item.correspondingAuthors.join("; "),
        item.affiliationLocation,
        item.affiliationCountries.join("; "),
        item.studySites.join("; "),
        item.textlessPages,
        item.elapsedMs,
      ]
        .map(csv)
        .join(","),
    );
  return `${rows.join("\n")}\n`;
}

function count(data, property, absent = "Unavailable") {
  const totals = new Map();
  for (const item of data) {
    const label = item[property] ?? absent;
    totals.set(label, (totals.get(label) ?? 0) + 1);
  }
  return [...totals]
    .map(([label, value]) => ({ label, value }))
    .sort((left, right) => right.value - left.value || left.label.localeCompare(right.label));
}

function counts(items) {
  return `<ul class="count-list">${items.map((item) => `<li><span>${html(item.label)}</span><strong>${printable(item.value)}</strong></li>`).join("")}</ul>`;
}
function searchText(item, basenames) {
  return [
    displayFile(item, basenames),
    item.status,
    userMessage(item),
    item.title,
    item.journal,
    item.articleType,
    item.correspondingAuthors.join(" "),
    item.affiliationLocation,
    item.affiliationCountries.join(" "),
    item.studySites.join(" "),
    sectionText(item.sections),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}
function range(item) {
  return item.page === null
    ? "page unavailable"
    : item.endPage === null || item.endPage === item.page
      ? `page ${item.page}`
      : `pages ${item.page}-${item.endPage}`;
}

function details(item, basenames) {
  const fields = [
    ["File", displayFile(item, basenames)],
    ["Text availability", item.status],
    ["Journal", text(item.journal)],
    ["Year", text(item.year)],
    ["Article type", articleTypeLabel(item.articleType)],
    ["Source article-type value", text(item.articleType)],
    ["Pages", text(item.pages)],
    ["Detected main figures", text(item.figures)],
    ["Detected main tables", text(item.tables)],
    ["Extracted characters", printable(item.totalCharacters)],
    ["References characters", printable(item.referencesCharacters)],
    [
      "Corresponding authors",
      item.correspondingAuthors.length ? item.correspondingAuthors.join("; ") : "Unavailable",
    ],
    ["Affiliation location", text(item.affiliationLocation)],
    [
      "Affiliation countries",
      item.affiliationCountries.length ? item.affiliationCountries.join("; ") : "Unavailable",
    ],
    ["Study sites", item.studySites.length ? item.studySites.join("; ") : "Unavailable"],
    ["Textless pages", text(item.textlessPages)],
    ["Analysis time", item.elapsedMs === null ? "Unavailable" : duration(item.elapsedMs)],
  ];
  const sectionList =
    item.sections.length === 0
      ? "<p>Section boundaries were unavailable.</p>"
      : `<ul>${item.sections.map((section) => `<li>${html(`${section.heading}, ${range(section)}, ${printable(section.characters)} characters`)}</li>`).join("")}</ul>`;
  const detailList = (heading, values) =>
    values.length === 0
      ? ""
      : `<h3>${heading}</h3><ul>${values.map((value) => `<li>${html(value)}</li>`).join("")}</ul>`;
  const message = userMessage(item);
  return `<details><summary>Paper ${item.index}: ${html(item.title ?? basename(item.file))}</summary>${message === null ? "" : `<p class="message">${html(message)}</p>`}<dl>${fields.map(([label, value]) => `<dt>${html(label)}</dt><dd>${html(value)}</dd>`).join("")}</dl><h3>Section chart inputs</h3>${sectionList}${detailList("Auxiliary sections", item.details.outsideChart)}${detailList("Detected figure captions", item.details.figureCaptions)}${detailList("Detected table captions", item.details.tableCaptions)}</details>`;
}

function report(data, basenames) {
  const availability = count(data.results, "status");
  const types = count(data.results, "articleType");
  const rendered = data.results.filter(
    (item) => item.status === "complete" || item.status === "partial",
  );
  const citation = rendered.filter(
    (item) => item.title !== null && item.journal !== null && item.year !== null,
  ).length;
  const charted = rendered.filter((item) => item.sections.length > 0).length;
  const availabilityDescription = `${rendered.length} rendered summaries (complete + partial)`;
  const cards = [
    ["Manifest entries", data.results.length, "Every nonblank manifest line"],
    ["Rendered summaries", rendered.length, "Complete or partial selectable text"],
    ["Citation triplets", citation, availabilityDescription],
    ["Section charts", charted, availabilityDescription],
    [
      "Textless or errors",
      data.results.length - rendered.length,
      "Image-only, unreadable, or runner error",
    ],
  ]
    .map(
      ([label, value, note]) =>
        `<article class="card"><p>${label}</p><strong>${printable(value)}</strong><span>${note}</span></article>`,
    )
    .join("");
  const rows = data.results
    .map(
      (item) =>
        `<tr data-search="${html(searchText(item, basenames))}" data-status="${html(item.status)}"><th scope="row">${item.index}</th><td>${html(item.status)}</td><td>${html(item.title ?? "Title unavailable")}</td><td>${html(item.journal ?? "Unavailable")}</td><td>${html(text(item.year))}</td><td>${html(articleTypeLabel(item.articleType))}</td><td>${html(item.correspondingAuthors[0] ?? "Unavailable")}</td><td>${html(item.affiliationLocation ?? "Unavailable")}</td><td>${html(text(item.figures))}</td><td>${html(text(item.tables))}</td><td>${item.sections.length}</td></tr>`,
    )
    .join("");
  const external =
    data.externalRequests.length === 0 ? "None recorded" : data.externalRequests.join(", ");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Paper Snapshot corpus report</title><style>
:root{color-scheme:light;font-family:Inter,ui-sans-serif,system-ui,sans-serif;color:#202124;background:#f7f7f3}body{margin:0;line-height:1.45}main{max-inline-size:88rem;margin:auto;padding:2rem clamp(1rem,4vw,3rem)}h1,h2,h3{line-height:1.15}h1{margin-block:0 .5rem}h2{margin-block-start:2rem}.lede,.note{color:#50545c;max-inline-size:74ch}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(10rem,1fr));gap:.8rem;margin-block:1.25rem}.card,.panel,details{background:#fff;border:1px solid #d9ddd8;border-radius:.7rem;padding:1rem}.card p,.card span{display:block;margin:0;color:#5b605d}.card strong{display:block;font-size:1.7rem;margin-block:.15rem}.summary-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(18rem,1fr));gap:1rem}.count-list{list-style:none;padding:0;margin:0}.count-list li{display:flex;justify-content:space-between;gap:1rem;border-block-end:1px solid #ebeeea;padding-block:.35rem}.count-list li:last-child{border:0}search{display:grid;grid-template-columns:minmax(16rem,1fr) auto;gap:.7rem;align-items:end;margin-block:1rem}label,select,input{font:inherit}input,select{box-sizing:border-box;min-block-size:2.75rem;border:1px solid #7b807d;border-radius:.35rem;padding-inline:.7rem;background:#fff}.result-count{margin:.5rem 0;color:#50545c}.table-wrap{overflow:auto;max-block-size:34rem;border:1px solid #d9ddd8;border-radius:.7rem;container-type:inline-size}table{border-collapse:separate;border-spacing:0;min-inline-size:68rem;inline-size:100%;background:#fff}thead{position:sticky;inset-block-start:0;z-index:1;background:#e7f1ec}th,td{padding:.55rem .65rem;text-align:start;vertical-align:top;border-block-end:1px solid #e3e7e1}tbody th{position:sticky;inset-inline-start:0;background:#fff}td:nth-child(3){min-inline-size:17rem}tr[data-status="error"]{background:#fff0ef}details{margin-block:.6rem}summary{cursor:pointer;font-weight:700}dl{display:grid;grid-template-columns:minmax(10rem,15rem) 1fr;gap:.35rem 1rem;margin:1rem 0}dt{font-weight:700}dd{margin:0;overflow-wrap:anywhere}.message{border-inline-start:.25rem solid #af5e00;padding-inline-start:.6rem}@container (width < 45rem){table{min-inline-size:55rem}}@media (max-width:40rem){main{padding:1rem}search{grid-template-columns:1fr}dl{grid-template-columns:1fr;gap:.1rem}dd{margin-block-end:.55rem}}
</style></head><body><main><h1>Paper Snapshot corpus report</h1><p class="lede">Extraction results for ${printable(data.results.length)} local PDF paths. Text availability describes whether the PDF supplied selectable text, not whether every field is correct. Citation fields, article type, section boundaries, and counts can be unavailable or require checking against the original paper.</p><section class="cards" aria-label="Corpus totals">${cards}</section><section class="summary-grid" aria-label="Corpus breakdowns"><article class="panel"><h2>Text availability</h2>${counts(availability)}</article><article class="panel"><h2>Article type</h2>${counts(types)}</article></section><p class="note">Runner generated ${html(data.generatedAt)} in ${html(duration(data.elapsedMs))}. External requests during the run: ${html(external)}. Manifest SHA-256: <code>${html(data.manifestSha256)}</code>. Bundle SHA-256: <code>${html(data.bundleSha256)}</code>.</p><h2 id="paper-table-title">All papers</h2><search><label for="query">Find a file, title, availability, heading, author, or location<input id="query" type="search" autocomplete="off"></label><label for="status">Text availability<select id="status"><option value="">All availability</option>${availability.map((item) => `<option value="${html(item.label)}">${html(item.label)}</option>`).join("")}</select></label></search><p id="result-count" class="result-count" aria-live="polite"></p><div class="table-wrap" tabindex="0" role="region" aria-labelledby="paper-table-title"><table><thead><tr><th>#</th><th>Text availability</th><th>Title</th><th>Journal</th><th>Year</th><th>Article type</th><th>Corresponding author</th><th>Affiliation location</th><th>Figures</th><th>Tables</th><th>Sections</th></tr></thead><tbody>${rows}</tbody></table></div><h2>Paper detail</h2>${data.results.map((item) => details(item, basenames)).join("")}</main><script>const query=document.querySelector("#query"),status=document.querySelector("#status"),count=document.querySelector("#result-count"),rows=[...document.querySelectorAll("tbody tr")];function filterRows(){const text=query.value.trim().toLowerCase(),selectedStatus=status.value;let visible=0;for(const row of rows){const show=(text===""||row.dataset.search.includes(text))&&(selectedStatus===""||row.dataset.status===selectedStatus);row.hidden=!show;if(show)visible+=1}count.textContent=visible+" matching papers"}query.addEventListener("input",filterRows);status.addEventListener("change",filterRows);filterRows();</script></body></html>`;
}

async function main() {
  const argumentsList = process.argv.slice(2);
  const basenames = argumentsList[0] === "--basenames";
  const paths = basenames ? argumentsList.slice(1) : argumentsList;
  if (paths.length !== 2)
    throw new Error(
      "Usage: node devel/report_paper_corpus.mjs [--basenames] <raw-results.json> <output-directory>",
    );
  const data = corpus(JSON.parse(await readFile(paths[0], "utf8")));
  await mkdir(paths[1], { recursive: true });
  await writeFile(join(paths[1], "papers.csv"), csvFor(data, basenames), "utf8");
  await writeFile(join(paths[1], "index.html"), report(data, basenames), "utf8");
  process.stdout.write(`Wrote ${data.results.length} rows to ${paths[1]}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
