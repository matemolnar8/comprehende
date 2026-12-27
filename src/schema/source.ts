import { groupsHoldingPath } from "./identity.ts";
import type {
  LinePinnedSource,
  ReviewDocument,
  ReviewGroup,
  Source,
  StoredReviewDocument,
} from "./types.ts";

export const SOURCE_HREF_PREFIX = "source:";
const SOURCE_LINK_RE = /\]\(\s*source:([^)\s]+)(?:\s+"[^"]*")?\s*\)/g;
const OPEN_FENCE_RE = /^(?: {0,3}(?:>|[-*+]|\d+[.)])[ \t]+| {0,3})(`{3,}|~{3,})(.*)$/;
const CLOSE_FENCE_RE = /^[ \t]*(?:>[ \t]*)*(`{3,}|~{3,})[ \t]*$/;

export const isLinePinned = (source: Source): source is LinePinnedSource =>
  source.kind === "pr-comment" &&
  source.path !== undefined &&
  source.side !== undefined &&
  source.line !== undefined;

export const sourceUrl = (source: Source) =>
  source.kind === "transcript" ? undefined : source.url;

/** Drops CommonMark fenced code blocks and inline code spans so syntax examples are not read as links. */
function stripMarkdownCode(text: string): string {
  const withoutFences = stripFencedCodeBlocks(text);
  return stripInlineCodeSpans(withoutFences);
}

function stripFencedCodeBlocks(text: string): string {
  const kept: string[] = [];
  let fence: { char: string; len: number } | null = null;

  for (const line of text.split(/\r?\n/)) {
    if (fence === null) {
      const open = line.match(OPEN_FENCE_RE);
      const marker = open?.[1];
      const info = open?.[2] ?? "";
      // CommonMark: backtick fence info strings cannot contain backticks (that is an inline code span).
      if (marker !== undefined && !(marker[0] === "`" && info.includes("`"))) {
        fence = { char: marker[0]!, len: marker.length };
        continue;
      }
      kept.push(line);
      continue;
    }

    const close = line.match(CLOSE_FENCE_RE);
    const marker = close?.[1];
    if (marker !== undefined && marker[0] === fence.char && marker.length >= fence.len) {
      fence = null;
    }
  }

  return kept.join("\n");
}

function stripInlineCodeSpans(text: string): string {
  let out = "";
  let i = 0;

  while (i < text.length) {
    const ch = text[i];
    if (ch === "\\" && i + 1 < text.length) {
      out += text.slice(i, i + 2);
      i += 2;
      continue;
    }
    if (ch !== "`") {
      out += ch;
      i += 1;
      continue;
    }

    let openEnd = i;
    while (openEnd < text.length && text[openEnd] === "`") openEnd += 1;
    const ticks = openEnd - i;
    const closeEnd = findClosingBackticks(text, openEnd, ticks);
    if (closeEnd === -1) {
      out += text.slice(i, openEnd);
      i = openEnd;
    } else {
      // Emit a space rather than empty string so `[x]` + `` `y` `` + `(source:id)` never fuses into a link.
      out += " ";
      i = closeEnd;
    }
  }

  return out;
}

function findClosingBackticks(text: string, from: number, ticks: number): number {
  let i = from;
  while (i < text.length) {
    if (text[i] === "\n") {
      let next = i + 1;
      while (next < text.length && (text[next] === " " || text[next] === "\t")) next += 1;
      if (text[next] === "\n") return -1;
      i += 1;
      continue;
    }
    if (text[i] !== "`") {
      i += 1;
      continue;
    }
    let runEnd = i;
    while (runEnd < text.length && text[runEnd] === "`") runEnd += 1;
    if (runEnd - i === ticks) return runEnd;
    i = runEnd;
  }
  return -1;
}

export function citationIds(text: string): string[] {
  const ids: string[] = [];
  for (const match of stripMarkdownCode(text).matchAll(SOURCE_LINK_RE)) {
    if (match[1]) ids.push(match[1]);
  }
  return ids;
}

export function parseSourceHref(href: string | undefined): string | undefined {
  if (!href?.startsWith(SOURCE_HREF_PREFIX) || href.length <= SOURCE_HREF_PREFIX.length) {
    return undefined;
  }
  return href.slice(SOURCE_HREF_PREFIX.length);
}

export const linePinnedSources = (sources: readonly Source[] | undefined) =>
  (sources ?? []).filter(isLinePinned);

export function textLineCount(content: string): number {
  if (content === "") return 0;
  const trimmed = content.endsWith("\n") ? content.slice(0, -1) : content;
  return trimmed.split("\n").length;
}

export type CitationRef = { where: string; id: string };

export function documentCitationRefs(doc: ReviewDocument | StoredReviewDocument): CitationRef[] {
  const refs: CitationRef[] = [];
  const collect = (where: string, text: string | undefined) => {
    if (text === undefined) return;
    for (const id of citationIds(text)) {
      refs.push({ where, id });
    }
  };

  collect("why", doc.why);
  collect("summary", doc.summary);
  doc.lookFor?.forEach((item, index) => collect(`lookFor[${index}]`, item));
  doc.parts?.forEach((part, index) => collect(`parts[${index}].summary`, part.summary));

  doc.groups.forEach((group, groupIndex) => {
    collect(`groups[${groupIndex}].why`, group.why);
    collect(`groups[${groupIndex}].summary`, group.summary);
    collect(`groups[${groupIndex}].attention.note`, group.attention?.note);
    group.questions?.forEach((question, index) =>
      collect(`groups[${groupIndex}].questions[${index}]`, question),
    );
    group.focus?.forEach((focus, index) =>
      collect(`groups[${groupIndex}].focus[${index}].caption`, focus.caption),
    );
    group.notes?.forEach((note, index) =>
      collect(`groups[${groupIndex}].notes[${index}].body`, note.body),
    );
    for (const [path, note] of Object.entries(group.fileNotes ?? {})) {
      collect(`groups[${groupIndex}].fileNotes[${JSON.stringify(path)}]`, note);
    }
  });

  return refs;
}

export function sourceCitationErrors(doc: ReviewDocument | StoredReviewDocument): string[] {
  const known = new Set((doc.sources ?? []).map((source) => source.id));
  const seen = new Set<string>();
  const errors: string[] = [];

  for (const { where, id } of documentCitationRefs(doc)) {
    const key = `${where}\0${id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (!known.has(id)) errors.push(`source: unknown id "${id}" in ${where}`);
  }

  return errors;
}

export function groupSourceIds(group: ReviewGroup): string[] {
  const cited = [
    group.why ?? "",
    group.summary,
    group.attention?.note ?? "",
    ...(group.questions ?? []),
    ...(group.focus ?? []).map((range) => range.caption),
    ...(group.notes ?? []).map((note) => note.body),
    ...Object.values(group.fileNotes ?? {}),
  ].flatMap(citationIds);

  return [...new Set([...(group.sources ?? []), ...cited])];
}

/** `renames` maps an old path to its new one, so an old-side pin finds a directory ref. */
export function groupIdForPinnedSource(
  doc: ReviewDocument,
  source: Source,
  renames: ReadonlyMap<string, string> = new Map(),
): string | undefined {
  if (!isLinePinned(source)) return undefined;

  const named = doc.groups.filter((group) => groupSourceIds(group).includes(source.id));
  const namedIds = new Set(named.map((group) => group.id));
  const pinnedPath =
    source.side === "old" ? (renames.get(source.path) ?? source.path) : source.path;
  const covering = groupsHoldingPath(doc.groups, pinnedPath);

  const match = covering.find((group) => namedIds.has(group.id)) ?? covering[0] ?? named[0];
  return match?.id;
}
