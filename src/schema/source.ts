import { groupsHoldingPath } from "./identity.ts";
import type { LinePinnedSource, ReviewDocument, Source } from "./types.ts";

export const SOURCE_HREF_PREFIX = "source:";

function escapeRegExp(value: string): string {
  return value.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function sourceLinkPattern(): RegExp {
  return new RegExp(
    `\\]\\(\\s*${escapeRegExp(SOURCE_HREF_PREFIX)}([^)\\s]+)(?:\\s+"[^"]*")?\\s*\\)`,
    "g",
  );
}

export function isLinePinned(source: Source): source is LinePinnedSource {
  return (
    source.kind === "pr-comment" &&
    source.path !== undefined &&
    source.side !== undefined &&
    source.line !== undefined
  );
}

export function sourceUrl(source: Source): string | undefined {
  return source.kind === "transcript" ? undefined : source.url;
}

export function citationIds(text: string): string[] {
  const ids: string[] = [];
  for (const match of text.matchAll(sourceLinkPattern())) {
    const id = match[1];
    if (id !== undefined && id !== "") {
      ids.push(id);
    }
  }
  return ids;
}

export type CitationRef = {
  where: string;
  id: string;
};

export function documentCitationRefs(document: ReviewDocument): CitationRef[] {
  const out: CitationRef[] = [];
  const add = (where: string, text: string | undefined): void => {
    if (text === undefined) {
      return;
    }
    for (const id of citationIds(text)) {
      out.push({ where, id });
    }
  };
  add("why", document.why);
  add("summary", document.summary);
  (document.lookFor ?? []).forEach((item, j) => {
    add(`lookFor[${j}]`, item);
  });
  (document.parts ?? []).forEach((part, i) => {
    add(`parts[${i}].summary`, part.summary);
  });
  document.groups.forEach((group, i) => {
    add(`groups[${i}].why`, group.why);
    add(`groups[${i}].summary`, group.summary);
    add(`groups[${i}].attention.note`, group.attention?.note);
    (group.questions ?? []).forEach((item, j) => {
      add(`groups[${i}].questions[${j}]`, item);
    });
    (group.focus ?? []).forEach((range, j) => {
      add(`groups[${i}].focus[${j}].caption`, range.caption);
    });
    (group.notes ?? []).forEach((note, j) => {
      add(`groups[${i}].notes[${j}].body`, note.body);
    });
    for (const [path, note] of Object.entries(group.fileNotes ?? {})) {
      add(`groups[${i}].fileNotes[${JSON.stringify(path)}]`, note);
    }
  });
  return out;
}

export function sourceCitationErrors(document: ReviewDocument): string[] {
  const known = new Set((document.sources ?? []).map((source) => source.id));
  const seen = new Set<string>();
  const errors: string[] = [];
  for (const { where, id } of documentCitationRefs(document)) {
    const key = `${where}\0${id}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    if (!known.has(id)) {
      errors.push(`source: unknown id "${id}" in ${where}`);
    }
  }
  return errors;
}

export function parseSourceHref(href: string | undefined): string | undefined {
  if (href === undefined || !href.startsWith(SOURCE_HREF_PREFIX)) {
    return undefined;
  }
  const id = href.slice(SOURCE_HREF_PREFIX.length);
  return id === "" ? undefined : id;
}

export function linePinnedSources(sources: readonly Source[] | undefined): LinePinnedSource[] {
  return (sources ?? []).filter(isLinePinned);
}

/** `renames` maps an old path to its new one, so an old-side pin finds a directory ref. */
export function groupIdForPinnedSource(
  document: ReviewDocument,
  source: Source,
  renames: ReadonlyMap<string, string> = new Map(),
): string | undefined {
  if (!isLinePinned(source)) {
    return undefined;
  }
  const named = document.groups.filter((group) => groupSourceIds(group).includes(source.id));
  const pinned = source.side === "old" ? (renames.get(source.path) ?? source.path) : source.path;
  const covering = groupsHoldingPath(document.groups, pinned);
  const both = covering.filter((group) => named.some((item) => item.id === group.id));
  return (both[0] ?? covering[0] ?? named[0])?.id;
}

export function groupSourceIds(group: ReviewDocument["groups"][number]): string[] {
  const named = group.sources ?? [];
  const cited = [
    group.why ?? "",
    group.summary,
    group.attention?.note ?? "",
    ...(group.questions ?? []),
    ...(group.focus ?? []).map((range) => range.caption),
    ...(group.notes ?? []).map((note) => note.body),
    ...Object.values(group.fileNotes ?? {}),
  ].flatMap(citationIds);
  return [...new Set([...named, ...cited])];
}

export function textLineCount(content: string): number {
  if (content === "") {
    return 0;
  }
  const stripped = content.endsWith("\n") ? content.slice(0, -1) : content;
  return stripped.split("\n").length;
}
