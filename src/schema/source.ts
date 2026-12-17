import { groupsHoldingPath } from "./identity.ts";
import type { LinePinnedSource, ReviewDocument, ReviewGroup, Source } from "./types.ts";

export const SOURCE_HREF_PREFIX = "source:";
const SOURCE_LINK_RE = /\]\(\s*source:([^)\s]+)(?:\s+"[^"]*")?\s*\)/g;

export const isLinePinned = (source: Source): source is LinePinnedSource =>
  source.kind === "pr-comment" &&
  source.path !== undefined &&
  source.side !== undefined &&
  source.line !== undefined;

export const sourceUrl = (source: Source) =>
  source.kind === "transcript" ? undefined : source.url;

export function citationIds(text: string): string[] {
  const ids: string[] = [];
  for (const match of text.matchAll(SOURCE_LINK_RE)) {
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

export function documentCitationRefs(doc: ReviewDocument): CitationRef[] {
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

export function sourceCitationErrors(doc: ReviewDocument): string[] {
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
