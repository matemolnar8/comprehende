import { REVIEW_BUCKETS, type ReviewBucket } from "../../api/types.ts";
import { padIndex } from "../../schema/types.ts";
import { groupOrderIndex, groupParts, isMixedReview, type PartGroup } from "./parts.ts";

export type Selection =
  | { kind: "overview" }
  | { kind: "changes" }
  | { kind: "group"; id: string }
  | { kind: ReviewBucket };

export type SelectionStackSource = {
  groups: PartGroup[];
  changes?: object;
  unassigned: { hunkCount: number };
  lockfiles?: { fileCount: number };
};

export type PartShiftSource = { groups: PartGroup[] };

// Only the group id and title feed the selection caption, so tests can pass a
// minimal meta instead of a full review.
export type SelectionCaptionMeta = {
  document: { title: string };
  groups: readonly { id: string; title: string }[];
};

const GROUP_HASH_PREFIX = "group/";

export function defaultSelection(source: SelectionStackSource): Selection {
  return source.groups.length > 0 ? { kind: "overview" } : { kind: REVIEW_BUCKETS.unassigned };
}

export function parseHash(hash: string): Selection | null {
  const path = (hash.startsWith("#") ? hash.slice(1) : hash).replace(/^\/+/, "");
  if (path === "overview" || path === "changes") return { kind: path };
  if (path === REVIEW_BUCKETS.unassigned || path === REVIEW_BUCKETS.lockfiles) {
    return { kind: path };
  }
  if (!path.startsWith(GROUP_HASH_PREFIX)) return null;
  const rawId = path.slice(GROUP_HASH_PREFIX.length);
  if (rawId === "") return null;
  try {
    const id = decodeURIComponent(rawId);
    return id === "" ? null : { kind: "group", id };
  } catch {
    return null;
  }
}

export function serializeHash(selection: Selection): string {
  return selection.kind === "group"
    ? `#${GROUP_HASH_PREFIX}${encodeURIComponent(selection.id)}`
    : `#${selection.kind}`;
}

export function selectionFromHash(source: SelectionStackSource, hash: string): Selection {
  return restoreSelection(source, parseHash(hash));
}

export function urlWithSelection(href: string, selection: Selection): string {
  const url = new URL(href);
  url.hash = serializeHash(selection);
  return url.href;
}

export function sameSelection(a: Selection, b: Selection | null): boolean {
  if (b === null) return false;
  return a.kind === "group" ? b.kind === "group" && b.id === a.id : a.kind === b.kind;
}

export function hashWriteMode(
  source: SelectionStackSource,
  currentHash: string,
  selection: Selection,
  initialized: boolean,
): "skip" | "replace" | "push" {
  const parsed = parseHash(currentHash);
  if (parsed !== null && sameSelection(parsed, selection)) return "skip";
  const parsedIsLive = parsed !== null && sameSelection(restoreSelection(source, parsed), parsed);
  return !initialized || !parsedIsLive ? "replace" : "push";
}

export function restoreSelection(
  source: SelectionStackSource,
  stored: Selection | null,
): Selection {
  // Invariant: unknown or missing buckets fall back to the default selection.
  if (
    stored === null ||
    (stored.kind === "group" && !source.groups.some((group) => group.id === stored.id)) ||
    (stored.kind === "changes" && source.changes === undefined) ||
    (stored.kind === REVIEW_BUCKETS.unassigned &&
      source.unassigned.hunkCount === 0 &&
      source.groups.length > 0) ||
    (stored.kind === REVIEW_BUCKETS.lockfiles && (source.lockfiles?.fileCount ?? 0) === 0)
  ) {
    return defaultSelection(source);
  }
  return stored;
}

/** Overview, then groups in part / dependsOn order. Unassigned and lockfiles stay off this walk. */
export function groupWalk(source: SelectionStackSource): Selection[] {
  return [
    { kind: "overview" },
    ...groupParts(source.groups).flatMap((part) =>
      part.groupIds.map((id) => ({ kind: "group" as const, id })),
    ),
  ];
}

export function selectionStack(source: SelectionStackSource): Selection[] {
  const ids = groupWalk(source);
  if (source.unassigned.hunkCount > 0) ids.push({ kind: REVIEW_BUCKETS.unassigned });
  if ((source.lockfiles?.fileCount ?? 0) > 0) ids.push({ kind: REVIEW_BUCKETS.lockfiles });
  return ids;
}

export function neighborSelection(
  source: SelectionStackSource | null,
  selection: Selection | null,
  delta: number,
): Selection | undefined {
  if (source === null || delta === 0) return undefined;
  const walk = groupWalk(source);
  const from: Selection | null = selection?.kind === "changes" ? { kind: "overview" } : selection;
  const current = walk.findIndex((item) => sameSelection(item, from));
  if (current >= 0) return walk[current + delta];
  return delta < 0 ? walk[walk.length - 1] : undefined;
}

export function shiftSelection(
  source: SelectionStackSource | null,
  selection: Selection | null,
  setSelection: (selection: Selection) => void,
  delta: number,
): void {
  const next = neighborSelection(source, selection, delta);
  if (next !== undefined) setSelection(next);
}

export function shiftPartSelection(
  meta: PartShiftSource | null,
  selection: Selection | null,
  setSelection: (selection: Selection) => void,
  delta: number,
): void {
  if (
    meta === null ||
    selection === null ||
    selection.kind === REVIEW_BUCKETS.unassigned ||
    selection.kind === REVIEW_BUCKETS.lockfiles
  ) {
    return;
  }
  const parts = groupParts(meta.groups);
  if (!isMixedReview(parts)) return;
  let current: number;
  if (selection.kind === "group") {
    current = parts.findIndex((part) => part.groupIds.includes(selection.id));
    if (current < 0) return;
  } else {
    current = delta > 0 ? -1 : parts.length;
  }
  const id = parts[(current + delta + parts.length) % parts.length]?.groupIds[0];
  if (id !== undefined && (selection.kind !== "group" || id !== selection.id)) {
    setSelection({ kind: "group", id });
  }
}

export function selectionCaption(
  meta: SelectionCaptionMeta,
  selection: Selection | null,
): { index?: string; title: string } {
  if (selection === null || selection.kind === "overview") return { title: "Overview" };
  if (selection.kind === "group") {
    const index = groupOrderIndex(groupParts(meta.groups), selection.id);
    const group = meta.groups.find((item) => item.id === selection.id);
    return { index: index > 0 ? padIndex(index) : undefined, title: group?.title ?? "Group" };
  }
  if (selection.kind === "changes") return { title: "What changed" };
  return { title: selection.kind === REVIEW_BUCKETS.unassigned ? "Unassigned" : "Lockfiles" };
}

export function selectionNavLabel(meta: SelectionCaptionMeta, selection: Selection | null): string {
  const caption = selectionCaption(meta, selection);
  return caption.index !== undefined ? `${caption.index} ${caption.title}` : caption.title;
}

export function pageTitle(meta: SelectionCaptionMeta, selection: Selection | null): string {
  return `${selectionNavLabel(meta, selection)} · ${meta.document.title}`;
}
