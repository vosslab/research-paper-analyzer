import type { CorrespondingAuthor, TextLine } from "./paper_report.js";

const CONTACT_MARKER = /[*\u204e\u2217\u2020\u2021\u00a7\u00b6\u21d1#!]$/u;
const CONTACT_LABEL =
  /^(?<prefix>[*\u204e\u2217\u2020\u2021\u00a7\u00b6\u21d1#!'\d\p{Cc}\s]*)(?:corresponding authors?\b|(?:for\s+)?correspondence(?=\s*(?::|$)|\s+to\b)|(?:address for correspondence|correspondence address)\b|additional correspondence authors?\b|e-?mail addresses? of the corresponding authors?\b)\s*(?<body>.*)$/iu;
const CONTACT_INSTRUCTION =
  /\b(?:address (?:all )?(?:correspondence(?: and reprint requests)?|reprint requests?) to|(?:author )?to whom (?:correspondence(?: and reprint requests)?|reprint requests?) should be (?:addressed\b|ad-$)|(?:correspondence|reprint requests?) (?:should|may)(?: also)? be (?:addressed|sent) to|correspondence and requests for materials\b)[.:]?\s*/i;
const BYLINE_END =
  /^(?:abstract|summary|keywords?|key words|background|introduction|article info|a r t i c l e i n f o|a b s t r a c t)\b/i;
const POSTAL_OR_CONTACT =
  /\b(?:address|street|avenue|road|building|room|floor|district|campus|center|centre|foundation|division|hall|box|dept|email|fax|telephone|phone|tel)\b/i;
const CONTACT_EMAIL = /[\p{L}\d._%+-]+@[\p{L}\d.-]+\.[\p{L}]{2,}/gu;
const DEGREES =
  /^(?:\(?\s*(?:M\.?D\.?|Ph\.?D\.?|M\.?S\.?|D\.?V\.?M\.?|M\.?P\.?H\.?|M\.?B\.?B\.?S\.?)\s*\)?)$/i;
const NAME_WORD = String.raw`(?:\p{Lu}\.?|\p{Lu}[\p{L}\p{M}'\u2019.-]*[\p{L}\p{M}])`;
const NAME_INITIALS = String.raw`(?:\p{Lu}\.\s*){1,6}`;
const NAME_PARTICLE = String.raw`(?:al|da|de|del|der|di|dos|du|la|le|ten|ter|van|von)`;
const PERSON_NAME = new RegExp(
  String.raw`^(?:(?:${NAME_INITIALS}|${NAME_WORD}\s+)(?:(?:${NAME_WORD}|${NAME_PARTICLE})\s+){0,4})?${NAME_WORD}$`,
  "u",
);

type BylineName = { name: string; line: TextLine; marker?: string };
type ContactNote = { body: string; marker?: string; singular: boolean; plural: boolean };

export function findCorrespondingAuthors(
  lines: TextLine[],
  affiliationPattern: RegExp,
): CorrespondingAuthor[] {
  const byline = findByline(lines, affiliationPattern);
  const authors = new Map<string, CorrespondingAuthor>();
  for (const [index, line] of lines.entries()) {
    const note = readContactNote(line.text);
    if (note === undefined) continue;

    const marked = note.marker === undefined ? [] : namesForMarker(byline, line, note.marker);
    const block = contactBlock(lines, index, note.body);
    let selected = marked;
    if (note.singular && marked.length === 1) {
      // Some journals use the singular label even when the note lists several named addresses.
      const addresses = [...block.matchAll(/\bmailing address for ([^:]+):/gi)].flatMap((match) => {
        const name = resolveBylineName(byline, match[1] ?? "");
        return name === undefined ? [] : [name];
      });
      if (addresses.includes(marked[0] ?? "")) selected = [...marked, ...addresses];
    } else {
      const direct = namesInContactBlock(block, byline, line.page, affiliationPattern);
      const inferred = [
        ...namesForContactInitials(block, byline),
        ...[...block.matchAll(CONTACT_EMAIL)].flatMap(([email]) => namesForEmail(byline, email)),
      ];

      // A shared affiliation mark alone cannot establish which authors handle correspondence.
      const unambiguousMark = marked.length === 1 || note.plural ? marked : [];
      selected = direct.length > 0 ? direct : [...unambiguousMark, ...inferred];
    }
    for (const name of uniqueNames(selected)) {
      const key = nameKey(name);
      if (!authors.has(key)) authors.set(key, { name, page: line.page });
    }
  }
  return [...authors.values()];
}

function readContactNote(value: string): ContactNote | undefined {
  const instruction = CONTACT_INSTRUCTION.exec(value);
  const labeled = CONTACT_LABEL.exec(value);
  if (instruction === null && labeled === null) return undefined;
  const prefix =
    instruction === null ? (labeled?.groups?.["prefix"] ?? "") : value.slice(0, instruction.index);
  const body =
    instruction === null
      ? (labeled?.groups?.["body"] ?? "")
      : value.slice(instruction.index + instruction[0].length);
  const marker = prefix.trim().match(CONTACT_MARKER)?.[0];
  return {
    body: body.replace(/^(?:to\b\s*)?[:.]?\s*/i, ""),
    marker,
    singular: /\bcorresponding author\b/i.test(value),
    plural: /\bcorresponding authors\b/i.test(value),
  };
}

function contactBlock(lines: TextLine[], index: number, body: string): string {
  const note = lines[index];
  if (note === undefined) return body;
  const following: string[] = [];
  let previous = note;
  for (const line of lines.slice(index + 1, index + 10)) {
    if (line.page !== note.page || readContactNote(line.text) !== undefined) break;
    if (/^\d{1,3}$/.test(line.text)) continue;
    const nearby =
      Math.abs(line.x - note.x) <= Math.max(45, note.size * 5) &&
      Math.abs(line.y - previous.y) <= Math.max(24, note.size * 2.5) &&
      line.size <= Math.max(11, note.size * 1.25);
    if (
      !nearby ||
      BYLINE_END.test(line.text) ||
      /^(?:doi:|https?:|received|accepted|\u00a9)/i.test(line.text)
    ) {
      break;
    }
    following.push(line.text);
    previous = line;
  }
  return [body, ...following]
    .join(" ")
    .replace(/^ad-\s*dressed\b[.:]?\s*/i, "")
    .replace(/(@[\p{L}\d.-]*[.@]|@)\s+(?=[\p{L}\d.-]+\.[\p{L}]{2,}\b)/gu, "$1");
}

function findByline(lines: TextLine[], affiliationPattern: RegExp): BylineName[] {
  const candidates: BylineName[] = [];
  for (const page of [1, 2]) {
    const front = lines
      .filter((line) => line.page === page)
      .sort((first, second) => second.y - first.y)
      .slice(0, 140);
    const lastBylineY = Math.max(
      -Infinity,
      ...front.filter((line) => BYLINE_END.test(line.text)).map((line) => line.y),
    );
    for (const [index, line] of front.entries()) {
      if (line.y < lastBylineY || BYLINE_END.test(line.text)) continue;
      if (
        /@|https?:|\b(?:et al|contributed by|received|accepted|copyright)\b/i.test(line.text) ||
        affiliationPattern.test(line.text) ||
        POSTAL_OR_CONTACT.test(line.text) ||
        readContactNote(line.text) !== undefined
      )
        continue;

      const chunks = line.text.split(/[,;]|\s+(?:and|&)\s+/i);
      for (const [chunkIndex, raw] of chunks.entries()) {
        const chunk = raw.trim().replace(/^(?:(?:and|by)\s+|[\p{P}\d]+\s*)+/iu, "");
        const next = chunks[chunkIndex + 1]?.trim();
        const marker =
          chunk.match(CONTACT_MARKER)?.[0] ??
          next?.match(/^([*\u204e\u2217\u2020\u2021\u00a7\u00b6\u21d1#!])$/u)?.[1];
        const name = displayName(
          chunk.replace(/\s*[\d*\u204e\u2217\u2020\u2021\u00a7\u00b6\u21d1#!?]+\s*$/u, ""),
          affiliationPattern,
        );
        if (name === undefined) continue;
        const detached =
          marker === undefined && chunkIndex === chunks.length - 1
            ? markerBesideByline(front.slice(Math.max(0, index - 10), index + 11), line)
            : undefined;
        candidates.push({ name, line, marker: marker ?? detached });
      }
    }
  }
  return candidates;
}

function markerBesideByline(nearby: TextLine[], line: TextLine): string | undefined {
  const marker = nearby
    .filter((other) => {
      if (!detachedMarker(other.text)) return false;
      const gap = other.x - line.x;
      if (
        gap <= 0 ||
        gap > line.text.length * line.size ||
        Math.abs(other.y - line.y) > Math.max(5, line.size * 0.6)
      )
        return false;
      return !nearby.some(
        (between) =>
          between.x > line.x &&
          between.x < other.x &&
          Math.abs(between.y - line.y) < 2 &&
          /\p{L}{2}/u.test(between.text),
      );
    })
    .sort((first, second) => first.x - second.x)[0];
  return marker === undefined ? undefined : detachedMarker(marker.text);
}

function detachedMarker(value: string): string | undefined {
  return value.match(
    /^[a-z\d,\s]*([*\u204e\u2217\u2020\u2021\u00a7\u00b6\u21d1#!])(?:$|\s*,)/u,
  )?.[1];
}

function namesForMarker(byline: BylineName[], note: TextLine, marker: string): string[] {
  return uniqueNames(
    byline
      .filter((candidate) => candidate.line.page === note.page && candidate.marker === marker)
      .map(({ name }) => name),
  );
}

function displayName(raw: string, affiliationPattern: RegExp): string | undefined {
  const name = repairNameText(raw)
    .replace(/\s+[-\u2010\u2011]\s+/g, "-")
    .replace(/([\p{Lu}]\.)(?=\p{Lu}\.)/gu, "$1 ")
    .replace(/([\p{Lu}])\.(?=[\p{Lu}][\p{Ll}])/gu, "$1. ")
    .replace(/\.$/, "")
    .trim();
  if (
    !name.includes(" ") ||
    !/\p{L}{2}$/u.test(name) ||
    !PERSON_NAME.test(name) ||
    affiliationPattern.test(name) ||
    POSTAL_OR_CONTACT.test(name) ||
    DEGREES.test(name)
  )
    return undefined;
  return name === name.toUpperCase()
    ? name.replace(/\p{Lu}[\p{Lu}\p{M}]+/gu, (word) => word.charAt(0) + word.slice(1).toLowerCase())
    : name;
}

function namesInContactBlock(
  block: string,
  byline: BylineName[],
  page: number,
  affiliationPattern: RegExp,
): string[] {
  const recipient = block.replace(/^(?:(?:should be )?(?:addressed|sent) to)\s*/i, "");
  if (/^at\b/i.test(recipient)) return [];
  const lead =
    recipient
      .replace(CONTACT_EMAIL, "@")
      .replace(/\b(Dr|Prof)\.\s+/gi, "$1 ")
      .split(/\s+(?:at\s*:?(?=\s)|e-?mail\b|fax\b|tel\b)|(?<!\b\p{Lu})\.\s+(?=\p{Lu}\p{L}+)/u)[0] ??
    "";
  const names: string[] = [];
  const parts = lead.split(/;|\s+(?:and|or|&)\s+/i);
  for (const part of parts) {
    const segments = part.split(/\s*,\s*/);
    const first = recipientName(segments[0] ?? "");
    const second = recipientName(segments[1] ?? "");
    // Some journals print a surname first, followed by given names after the comma.
    const inverted =
      /^\p{Lu}[\p{L}'\u2019-]+$/u.test(first) && second !== ""
        ? resolveBylineName(byline, `${second} ${first}`)
        : undefined;
    let started = false;
    for (const [index, segment] of segments.entries()) {
      if (inverted !== undefined && index < 2) {
        if (index === 0) names.push(inverted);
        started = true;
        continue;
      }
      const raw = recipientName(segment);
      if (affiliationPattern.test(raw) || POSTAL_OR_CONTACT.test(raw) || /\d/.test(raw)) {
        return uniqueNames(names);
      }
      const label = displayName(
        raw.replace(/^(?:prof(?:essor)?\.?|dr\.?)\s+/i, ""),
        affiliationPattern,
      );
      const resolved = resolveBylineName(byline, raw);
      if (resolved !== undefined) {
        names.push(resolved);
      } else if (
        page <= 2 &&
        label !== undefined &&
        (segment.includes("@") || (index === 0 && parts[0] === part))
      ) {
        names.push(label);
      } else if (started) {
        return uniqueNames(names);
      }
      started = true;
    }
  }
  return uniqueNames(names);
}

function recipientName(segment: string): string {
  return segment.split(/\s*[(@<]/, 1)[0]?.trim() ?? "";
}

function repairNameText(value: string): string {
  return value
    .replace(/(\p{L})\s*\u00a8\s*(?=\p{L})/gu, "$1\u0308")
    .replace(/(\p{L})\s*\u00b4\s*(?=\p{L})/gu, "$1\u0301")
    .replace(/(?<=\p{L})\s+ff\b/gu, "ff")
    .normalize("NFKC");
}

function resolveBylineName(byline: BylineName[], raw: string): string | undefined {
  const name = repairNameText(raw)
    .trim()
    .replace(/^(?:prof(?:essor)?\.?|dr\.?)\s+/i, "");
  if (!/^[\p{L}\p{M}.'\u2019\-\s]+$/u.test(name)) return undefined;
  const parts = name.replace(/(\p{Lu}\.)(?=\p{Lu})/gu, "$1 ").split(/\s+/);
  const keys = parts.map(nameKey);
  return uniqueBylineMatch(byline, (candidate) => {
    if (nameKey(candidate) === nameKey(name)) return true;
    const author = candidate.split(/\s+/).map(nameKey);
    const surname = keys[keys.length - 1];
    const given = keys.slice(0, -1);
    return (
      surname === author[author.length - 1] &&
      (given.length > 0 || /^\s*(?:prof(?:essor)?\.?|dr\.?)\s/i.test(raw)) &&
      given.every((part, index) =>
        part.length === 1 ? author[index]?.startsWith(part) : author[index] === part,
      )
    );
  });
}

function namesForContactInitials(block: string, byline: BylineName[]): string[] {
  const recipient = block.replace(/^(?:(?:should be )?(?:addressed|sent) to)\s*/i, "");
  const prefix =
    recipient
      .replace(/\([^()]*@[^()]*\)/g, "")
      .replace(CONTACT_EMAIL, "")
      .split(/\s+(?:at\b|e-?mail\b|fax\b)/i, 1)[0] ?? "";
  // Initials are meaningful in the recipient list or a parenthetical email attribution.
  const names: string[] = [];
  const emailAttributions = [...block.matchAll(CONTACT_EMAIL)].flatMap((email) => {
    const start = (email.index ?? 0) + email[0].length;
    const attribution = block.slice(start).match(/^\s*\(([^()@]{2,80})\)/)?.[1];
    return attribution === undefined ? [] : [attribution];
  });
  for (const portion of [prefix, ...emailAttributions]) {
    for (const raw of portion.split(/,|;|\s+(?:and|or|&)\s+/i)) {
      const initials = raw.trim();
      const named = emailAttributions.includes(portion)
        ? resolveBylineName(byline, initials)
        : undefined;
      const initialForm =
        /^(?:\p{Lu}\.\s*){2,6}$/u.test(initials) ||
        (emailAttributions.includes(portion) && /^\p{Lu}{2,5}$/u.test(initials));
      const match =
        named ??
        (initialForm
          ? uniqueBylineMatch(byline, (name) => initialsForName(name) === nameKey(initials))
          : undefined);
      if (match !== undefined) names.push(match);
    }
  }
  return names;
}

function namesForEmail(byline: BylineName[], email: string): string[] {
  const local = nameKey(email.split("@", 1)[0] ?? "");
  if (local.length < 2) return [];
  const match = uniqueBylineMatch(byline, (name) => {
    const words = name.split(/\s+/);
    const given = nameKey(words[0] ?? "");
    const fullGiven = nameKey(
      words
        .slice(0, -1)
        .filter((word) => nameKey(word).length > 1)
        .join(""),
    );
    const surname = words[words.length - 1] ?? "";
    const initials = initialsForName(name);
    return [
      nameKey(name),
      initials,
      ...(given.length >= 4 ? [given] : []),
      ...[surname, ...surname.split("-")].flatMap((part) => {
        const last = nameKey(part);
        return last.length < 2
          ? []
          : [
              last,
              `${given}${last}`,
              `${fullGiven}${last}`,
              `${last}${given}`,
              `${initials.slice(0, 1)}${last}`,
              `${initials.slice(0, -1)}${last}`,
              `${given}${last.slice(0, 1)}`,
            ];
      }),
    ].includes(local);
  });
  return match === undefined ? [] : [match];
}

function uniqueBylineMatch(
  byline: BylineName[],
  matches: (name: string) => boolean,
): string | undefined {
  const found = byline.filter(({ name }) => matches(name));
  const firstPage = found.filter(({ line }) => line.page === 1);
  const names = uniqueNames((firstPage.length > 0 ? firstPage : found).map(({ name }) => name));
  return names.length === 1 ? names[0] : undefined;
}

function uniqueNames(names: string[]): string[] {
  return [...new Map(names.map((name) => [nameKey(name), name])).values()];
}

function initialsForName(value: string): string {
  return value
    .split(/\s+/)
    .map((part) => nameKey(part).slice(0, 1))
    .join("");
}

function nameKey(value: string): string {
  return value
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^\p{L}]/gu, "");
}
