import { flattenHunks, toHunkRef } from "../git/diff.ts";
import {
  formatStoredHunkRef,
  hunkKey,
  isDirHunkRef,
  isLocatedHunkRef,
  refCoversPath,
  type LocatedHunkRef,
} from "../schema/identity.ts";
import { isLockfilePath } from "../schema/lockfile.ts";
import { shortSha } from "../schema/types.ts";
import type {
  DiffFile,
  LiveHunk,
  ReviewDocument,
  ReviewGroup,
  ReviewHunkRef,
  ReviewSource,
} from "../schema/types.ts";
import { carryAnchors, type CarriedHunk } from "./anchors.ts";
import { BATCH_CHARS, plural } from "./batch.ts";
import { joinCoverage } from "./coverage.ts";
import { buildDigest, type DigestFile } from "./digest.ts";
import { DRAFT_GROUP_STUB, draftUpdateWhy } from "./draft.ts";
import { numberedPatch } from "./show.ts";

export type HunkMatch = { previous: LiveHunk; next: LiveHunk };

export type HunkDelta = {
  /** Same path, same added and removed lines. The starts may differ. */
  same: HunkMatch[];
  /** Same path, overlapping old-side lines, different changed lines: the hunk was edited. */
  changed: HunkMatch[];
  /** Like changed, but the added and removed text is the same once whitespace is dropped. */
  reformat: HunkMatch[];
  added: LiveHunk[];
  removed: LiveHunk[];
};

export type GroupRefresh = {
  id: string;
  /** Refs whose hunk or file left the diff. */
  dropped: ReviewHunkRef[];
  /** Located refs rewritten to the hunk's new start. */
  moved: number;
  /** Hunks of this group that were edited since the previous review. */
  changed: LiveHunk[];
  /** Hunks of this group that only changed whitespace since the previous review. */
  reformatted: LiveHunk[];
  /** Added hunks a path ref of this group now covers. */
  newHunks: LiveHunk[];
  /** Focus ranges and notes dropped because their hunk was edited, file notes because their file was. */
  droppedAnchors: { focus: number; notes: number; fileNotes: number };
  empty: boolean;
};

export type RefreshResult = {
  document: ReviewDocument;
  previous: ReviewSource;
  delta: HunkDelta;
  groups: GroupRefresh[];
  unchanged: string[];
  update?: { id: string; hunks: LiveHunk[] };
};

/** A hunk keeps its identity across a push or rebase when its path and its changed lines are the same. */
export function matchHunks(previous: readonly DiffFile[], next: readonly DiffFile[]): HunkDelta {
  const pool = new Map<string, LiveHunk[]>();
  for (const file of previous) {
    for (const hunk of flattenHunks([file])) {
      const key = contentKey(file, hunk);
      const bucket = pool.get(key);
      if (bucket === undefined) {
        pool.set(key, [hunk]);
      } else {
        bucket.push(hunk);
      }
    }
  }
  const same: HunkMatch[] = [];
  const unmatched: LiveHunk[] = [];
  for (const file of next) {
    for (const hunk of flattenHunks([file])) {
      const match = pool.get(contentKey(file, hunk))?.shift();
      if (match === undefined) {
        unmatched.push(hunk);
      } else {
        same.push({ previous: match, next: hunk });
      }
    }
  }
  const removed = [...pool.values()].flat();
  const changed: HunkMatch[] = [];
  const reformat: HunkMatch[] = [];
  const added: LiveHunk[] = [];
  for (const hunk of unmatched) {
    const at = removed.findIndex((item) => item.path === hunk.path && overlapsOldSide(item, hunk));
    if (at === -1) {
      added.push(hunk);
      continue;
    }
    const [previous] = removed.splice(at, 1);
    if (previous === undefined) {
      continue;
    }
    const match = { previous, next: hunk };
    if (squashedText(previous) === squashedText(hunk)) {
      reformat.push(match);
    } else {
      changed.push(match);
    }
  }
  return { same, changed, reformat, added, removed };
}

/** Added text and removed text with every whitespace character dropped. */
function squashedText(hunk: LiveHunk): string {
  const text = (kind: "add" | "del"): string =>
    hunk.lines
      .filter((line) => line.kind === kind)
      .map((line) => line.text.replace(/\s+/g, ""))
      .join("");
  return `${text("add")}\0${text("del")}`;
}

function overlapsOldSide(a: LiveHunk, b: LiveHunk): boolean {
  const end = (hunk: LiveHunk): number => hunk.oldStart + Math.max(hunk.oldLines, 1) - 1;
  return a.oldStart <= end(b) && b.oldStart <= end(a);
}

function contentKey(file: DiffFile, hunk: LiveHunk): string {
  const changed = hunk.lines.filter((line) => line.kind !== "ctx");
  const body =
    changed.length === 0
      ? file.headerPatch
      : changed.map((line) => `${line.kind}:${line.text}`).join("\n");
  return `${hunk.path}\0${body}`;
}

/**
 * Carry the interpretation over to the new range: re-point located refs, drop refs whose hunk
 * left the diff, and draft an update group for hunks no group covers. Prose is untouched.
 */
export function refreshDocument(
  document: ReviewDocument,
  previous: readonly DiffFile[],
  next: readonly DiffFile[],
  source: ReviewSource,
): RefreshResult {
  const delta = matchHunks(previous, next);
  const nextLive = flattenHunks(next);
  const nextByKey = new Map(nextLive.map((hunk) => [hunkKey(hunk), hunk]));
  const nextByPath = groupByPath(nextLive);
  const addedByPath = groupByPath(delta.added);
  const changedByPath = groupByPath(delta.changed.map((match) => match.next));
  const reformatByPath = groupByPath(delta.reformat.map((match) => match.next));
  const previousLive = flattenHunks(previous);
  const carried = new Map<string, CarriedHunk>();
  for (const match of delta.same) {
    carried.set(hunkKey(match.previous), { next: match.next, kind: "same" });
  }
  for (const match of delta.changed) {
    carried.set(hunkKey(match.previous), { next: match.next, kind: "changed" });
  }
  for (const match of delta.reformat) {
    carried.set(hunkKey(match.previous), { next: match.next, kind: "reformat" });
  }
  for (const hunk of delta.removed) {
    carried.set(hunkKey(hunk), undefined);
  }
  const editedPaths = new Set(
    [
      ...[...delta.changed, ...delta.reformat].map((match) => match.next),
      ...delta.added,
      ...delta.removed,
    ].map((hunk) => hunk.path),
  );

  const groups: GroupRefresh[] = [];
  const unchanged: string[] = [];
  const nextGroups = document.groups.map((group) => {
    const change: GroupRefresh = {
      id: group.id,
      dropped: [],
      moved: 0,
      changed: [],
      reformatted: [],
      newHunks: [],
      droppedAnchors: { focus: 0, notes: 0, fileNotes: 0 },
      empty: false,
    };
    const refs: ReviewHunkRef[] = [];
    const seen = new Set<string>();
    const keep = (ref: ReviewHunkRef): void => {
      const key = isLocatedHunkRef(ref) ? hunkKey(ref) : formatStoredHunkRef(ref);
      if (!seen.has(key)) {
        seen.add(key);
        refs.push(ref);
      }
    };
    for (const ref of group.hunkRefs) {
      if (!isDirHunkRef(ref) && isLockfilePath(ref.path)) {
        keep(ref);
        continue;
      }
      if (!isLocatedHunkRef(ref)) {
        const paths = [...nextByPath.keys()].filter((path) => refCoversPath(ref, path));
        if (paths.length === 0) {
          change.dropped.push(ref);
          continue;
        }
        keep(ref);
        for (const path of paths) {
          change.changed.push(...(changedByPath.get(path) ?? []));
          change.reformatted.push(...(reformatByPath.get(path) ?? []));
          if (!isDirHunkRef(ref)) {
            change.newHunks.push(...(addedByPath.get(path) ?? []));
          }
        }
        continue;
      }
      const key = hunkKey(ref);
      if (carried.has(key)) {
        const to = carried.get(key);
        if (to === undefined) {
          change.dropped.push(ref);
          continue;
        }
        const moved = locatedRef(to.next);
        if (hunkKey(moved) !== key) {
          change.moved += 1;
        }
        if (to.kind === "changed") {
          change.changed.push(to.next);
        } else if (to.kind === "reformat") {
          change.reformatted.push(to.next);
        }
        keep(moved);
        continue;
      }
      if (nextByKey.has(key)) {
        keep(ref);
      } else {
        change.dropped.push(ref);
      }
    }
    change.empty = refs.length === 0;
    const { focus: _focus, notes: _notes, fileNotes, ...rest } = group;
    const anchors = carryAnchors(group, previousLive, carried);
    // A file note describes the whole file, so it holds only while every hunk of that file is the same.
    const liveFileNotes = Object.entries(fileNotes ?? {}).filter(([path]) => nextByPath.has(path));
    const keptFileNotes = liveFileNotes.filter(([path]) => !editedPaths.has(path));
    const droppedFileNotes = liveFileNotes.length - keptFileNotes.length;
    change.droppedAnchors = { ...anchors.changed, fileNotes: droppedFileNotes };
    if (
      change.dropped.length > 0 ||
      change.moved > 0 ||
      change.changed.length > 0 ||
      change.reformatted.length > 0 ||
      change.newHunks.length > 0 ||
      anchors.changed.focus + anchors.changed.notes + droppedFileNotes > 0
    ) {
      groups.push(change);
    } else {
      unchanged.push(group.id);
    }
    return {
      ...rest,
      ...(anchors.focus.length > 0 ? { focus: anchors.focus } : {}),
      ...(anchors.notes.length > 0 ? { notes: anchors.notes } : {}),
      ...(keptFileNotes.length > 0 ? { fileNotes: Object.fromEntries(keptFileNotes) } : {}),
      hunkRefs: refs,
    };
  });

  const refreshed: ReviewDocument = { ...document, source, groups: nextGroups };
  // A new hunk under a directory ref goes to update too, so it is read rather than absorbed.
  const coverage = joinCoverage(refreshed, nextLive);
  const addedKeys = new Set(delta.added.map(hunkKey));
  const uncovered = [
    ...new Map(
      [
        ...coverage.unassigned,
        ...coverage.groups
          .flatMap((group) => group.dirHunks)
          .filter((hunk) => addedKeys.has(hunkKey(hunk))),
      ].map((hunk) => [hunkKey(hunk), hunk]),
    ).values(),
  ];
  if (uncovered.length === 0) {
    return { document: refreshed, previous: document.source, delta, groups, unchanged };
  }
  const update = updateGroup(document, uncovered, nextByPath);
  return {
    document: { ...refreshed, groups: [...nextGroups, update] },
    previous: document.source,
    delta,
    groups,
    unchanged,
    update: { id: update.id, hunks: uncovered },
  };
}

function updateGroup(
  document: ReviewDocument,
  uncovered: LiveHunk[],
  nextByPath: Map<string, LiveHunk[]>,
): ReviewGroup {
  const ids = new Set(document.groups.map((group) => group.id));
  let id = "update";
  for (let n = 2; ids.has(id); n += 1) {
    id = `update-${n}`;
  }
  const refs: ReviewHunkRef[] = [];
  const seen = new Set<string>();
  for (const hunk of uncovered) {
    const atPath = nextByPath.get(hunk.path) ?? [];
    const ref: ReviewHunkRef =
      atPath.length <= 1 && hunk.oldPath === undefined ? { path: hunk.path } : locatedRef(hunk);
    const key = formatStoredHunkRef(ref);
    if (!seen.has(key)) {
      seen.add(key);
      refs.push(ref);
    }
  }
  const since = document.source.headSha;
  return {
    id,
    title: "Update",
    why: draftUpdateWhy(since === undefined ? "the last review" : shortSha(since)),
    summary: DRAFT_GROUP_STUB,
    suggestedOrder: Math.max(-1, ...document.groups.map((group) => group.suggestedOrder)) + 1,
    hunkRefs: refs,
  };
}

function locatedRef(hunk: LiveHunk): LocatedHunkRef {
  const ref: LocatedHunkRef = {
    path: hunk.path,
    oldStart: hunk.oldStart,
    newStart: hunk.newStart,
  };
  if (hunk.oldPath !== undefined) {
    ref.oldPath = hunk.oldPath;
  }
  return ref;
}

function groupByPath(hunks: LiveHunk[]): Map<string, LiveHunk[]> {
  const byPath = new Map<string, LiveHunk[]>();
  for (const hunk of hunks) {
    const bucket = byPath.get(hunk.path);
    if (bucket === undefined) {
      byPath.set(hunk.path, [hunk]);
    } else {
      bucket.push(hunk);
    }
  }
  return byPath;
}

export type RefreshContext = {
  /** Subjects of commits in the new head that the previous head did not have. */
  commits: string[];
  /** Source ids whose comment pin no longer sits on a live line. */
  stalePins: string[];
};

/**
 * One line per file that changed since the previous review, plus per-group changes. When `new`
 * and `changed` hunks fit within `budget`, emits `read: inline` and appends their numbered
 * patches up to `# End of delta`; otherwise emits a `read: show ...` line naming every target.
 */
export function formatRefresh(
  result: RefreshResult,
  next: readonly DiffFile[],
  context: RefreshContext,
  budget = BATCH_CHARS,
): string {
  const { previous, document, delta } = result;
  const source = document.source;
  const range = source.range ?? `${source.baseRef}...${source.headRef}`;
  const head = `head ${pair(previous.headSha, source.headSha)}`;
  const base =
    previous.baseSha === source.baseSha
      ? "base unchanged"
      : `base ${pair(previous.baseSha, source.baseSha)}`;

  const previousPaths = new Set([
    ...delta.same.map((match) => match.previous.path),
    ...delta.changed.map((match) => match.previous.path),
    ...delta.reformat.map((match) => match.previous.path),
    ...delta.removed.map((hunk) => hunk.path),
  ]);
  const addedByPath = groupByPath(delta.added);
  const changedByPath = groupByPath(
    [...delta.changed, ...delta.reformat].map((match) => match.next),
  );
  const removedByPath = groupByPath(delta.removed);
  const digests = buildDigest(next).files;
  const gone = [...removedByPath.keys()].filter(
    (path) => !digests.some((file) => file.path === path),
  );
  const changed = digests.filter(
    (file) =>
      addedByPath.has(file.path) || changedByPath.has(file.path) || removedByPath.has(file.path),
  );
  const fresh = changed.filter((file) => !previousPaths.has(file.path));
  const edited = changed.length - fresh.length;
  const same = digests.length - changed.length;
  const header = [
    `# Refresh ${range} — ${head} · ${base}`,
    `# ${count(edited, "file")} changed · ${fresh.length} new · ${gone.length} gone · ${same} same`,
  ];
  const lines: string[] = [];

  if (context.commits.length > 0) {
    lines.push(`Commits since ${shortSha(previous.headSha ?? "")}:`);
    lines.push(...context.commits.map((subject) => `- ${subject}`));
  }

  const coverage = joinCoverage(document, flattenHunks(next));
  const groupsAt = (path: string): string[] =>
    coverage.groups
      .filter((group) => group.hunks.some((hunk) => hunk.path === path))
      .map((group) => group.group.id);
  const sameKeys = new Set(delta.same.map((match) => hunkKey(match.next)));
  const changedKeys = new Set(delta.changed.map((match) => hunkKey(match.next)));
  const reformatKeys = new Set(delta.reformat.map((match) => hunkKey(match.next)));
  const tag = (key: string): string =>
    sameKeys.has(key)
      ? "same"
      : changedKeys.has(key)
        ? "changed"
        : reformatKeys.has(key)
          ? "reformat"
          : "new";
  const wasIn = (path: string): string[] =>
    result.groups
      .filter((group) =>
        group.dropped.some((ref) =>
          isDirHunkRef(ref) ? refCoversPath(ref, path) : ref.path === path,
        ),
      )
      .map((group) => group.id);

  if (changed.length > 0 || gone.length > 0) {
    lines.push("Files:");
  }
  for (const file of changed) {
    const isNew = !previousPaths.has(file.path);
    const bits = [`- ${file.path}`, `${file.status} +${file.added}/-${file.removed}`, file.kind];
    if (file.oldPath !== undefined) {
      bits.push(`was ${file.oldPath}`);
    }
    if (isNew) {
      bits.push("new");
    } else {
      bits.push(
        `hunks: ${file.hunks.map((hunk) => `${hunk.ref} ${tag(digestKey(file, hunk))}`).join(", ")}`,
      );
      const removed = removedByPath.get(file.path) ?? [];
      if (removed.length > 0) {
        bits.push(
          `gone: ${removed.map((hunk) => formatStoredHunkRef(toHunkRef(hunk))).join(", ")}`,
        );
      }
    }
    const symbols = [
      ...new Set(
        file.hunks
          .filter((hunk) => !sameKeys.has(digestKey(file, hunk)))
          .flatMap((hunk) => hunk.symbols),
      ),
    ];
    if (symbols.length > 0) {
      bits.push(`symbols: ${symbols.join(", ")}`);
    }
    const groups = groupsAt(file.path);
    if (groups.length > 0) {
      bits.push(`in ${groups.join(", ")}`);
    }
    lines.push(bits.join(" · "));
  }
  for (const path of gone) {
    const bits = [`- ${path}`, "gone"];
    const groups = wasIn(path);
    if (groups.length > 0) {
      bits.push(`was in ${groups.join(", ")}`);
    }
    lines.push(bits.join(" · "));
  }

  lines.push("Groups:");
  for (const group of result.groups) {
    const bits: string[] = [];
    if (group.changed.length > 0) {
      bits.push(`${count(group.changed.length, "hunk")} changed`);
    }
    if (group.reformatted.length > 0) {
      bits.push(`${count(group.reformatted.length, "hunk")} reformatted`);
    }
    if (group.newHunks.length > 0) {
      bits.push(count(group.newHunks.length, "new hunk"));
    }
    if (group.droppedAnchors.focus > 0) {
      bits.push(`${count(group.droppedAnchors.focus, "focus range")} dropped`);
    }
    if (group.droppedAnchors.notes > 0) {
      bits.push(`${count(group.droppedAnchors.notes, "note")} dropped`);
    }
    if (group.droppedAnchors.fileNotes > 0) {
      bits.push(`${count(group.droppedAnchors.fileNotes, "file note")} dropped`);
    }
    if (group.dropped.length > 0) {
      bits.push(`${count(group.dropped.length, "ref")} gone`);
    }
    if (group.moved > 0) {
      bits.push(`${count(group.moved, "ref")} re-pointed`);
    }
    if (group.empty) {
      bits.push("now empty");
    } else {
      const questions = document.groups.find((item) => item.id === group.id)?.questions ?? [];
      if (questions.length > 0) {
        bits.push(`${count(questions.length, "question")} to re-check`);
      }
    }
    lines.push(`- ${group.id}: ${bits.join(" · ")}`);
  }
  if (result.update !== undefined) {
    lines.push(
      `- ${result.update.id}: draft · ${count(result.update.hunks.length, "uncovered hunk")}`,
    );
  }
  if (result.unchanged.length > 0) {
    lines.push(`- same: ${result.unchanged.join(", ")}`);
  }
  if (context.stalePins.length > 0) {
    lines.push(`Pins off a live line: ${context.stalePins.join(", ")}`);
  }
  const legacy = legacyLookForLine(document);
  if (legacy !== undefined) {
    lines.push(legacy);
  }
  const deltaEntries = collectDelta(next, delta);
  if (deltaEntries.length === 0) {
    return [...header, ...lines].join("\n");
  }
  const stats = countDelta(deltaEntries);
  const inlineRead = `read: inline · ${plural(stats.hunks, "hunk")} in ${plural(stats.files, "file")} · ${plural(stats.changedLines, "changed line")}`;
  const inlineReport = [...header, inlineRead, ...lines].join("\n");
  const combined = `${inlineReport}\n\n${formatDeltaBlock(deltaEntries, stats)}`;
  if (combined.length <= budget) {
    return combined;
  }
  return [...header, ...lines, "", formatDeltaReadTargets(deltaEntries, source)].join("\n");
}

type DeltaEntry = {
  file: DiffFile;
  hunks: LiveHunk[];
  wholeFile: boolean;
};

type DeltaStats = {
  hunks: number;
  files: number;
  changedLines: number;
};

const SIMPLE_REF = /^[A-Za-z0-9._/@^~-]+$/;

function collectDelta(next: readonly DiffFile[], delta: HunkDelta): DeltaEntry[] {
  const keys = new Set([
    ...delta.added.map(hunkKey),
    ...delta.changed.map((match) => hunkKey(match.next)),
  ]);
  if (keys.size === 0) {
    return [];
  }
  const entries: DeltaEntry[] = [];
  for (const file of next) {
    if (isLockfilePath(file.path) || file.binary || file.image || file.generated === true) {
      continue;
    }
    const hunks = file.hunks.filter((hunk) => keys.has(hunkKey(hunk)));
    if (hunks.length === 0) {
      continue;
    }
    entries.push({ file, hunks, wholeFile: hunks.length === file.hunks.length });
  }
  return entries;
}

function countDelta(entries: readonly DeltaEntry[]): DeltaStats {
  let hunks = 0;
  let changedLines = 0;
  for (const entry of entries) {
    hunks += entry.hunks.length;
    for (const hunk of entry.hunks) {
      for (const line of hunk.lines) {
        if (line.kind !== "ctx") {
          changedLines += 1;
        }
      }
    }
  }
  return { hunks, files: entries.length, changedLines };
}

function formatDeltaBlock(entries: readonly DeltaEntry[], stats: DeltaStats): string {
  const lines = [
    `# Delta · ${plural(stats.hunks, "hunk")} in ${plural(stats.files, "file")} · ${plural(stats.changedLines, "changed line")}`,
  ];
  for (const entry of entries) {
    lines.push(numberedPatch(entry.file, entry.hunks));
  }
  lines.push("# End of delta");
  return lines.join("\n");
}

function formatDeltaReadTargets(entries: readonly DeltaEntry[], source: ReviewSource): string {
  const base = source.baseSha ?? source.baseRef;
  const head = source.headSha ?? source.headRef;
  const flags: string[] = [];
  for (const entry of entries) {
    if (entry.wholeFile && entry.file.oldPath === undefined) {
      flags.push(`--file ${quoteShell(entry.file.path)}`);
      continue;
    }
    for (const hunk of entry.hunks) {
      const ref = locatedRef(
        hunk.oldPath === undefined && entry.file.oldPath !== undefined
          ? { ...hunk, oldPath: entry.file.oldPath }
          : hunk,
      );
      flags.push(`--hunk ${quoteShell(formatStoredHunkRef(ref))}`);
    }
  }
  return `read: show --base ${quoteRef(base)} --head ${quoteRef(head)} ${flags.join(" ")}`;
}

function quoteRef(value: string): string {
  return SIMPLE_REF.test(value) ? value : quoteShell(value);
}

function quoteShell(value: string): string {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

/** Names the groups that still hold the old group lookFor. */
export function legacyLookForLine(document: ReviewDocument): string | undefined {
  const ids = document.groups
    .filter((group) => group.legacyLookFor !== undefined)
    .map((group) => group.id);
  return ids.length === 0 ? undefined : `lookFor to convert to attention: ${ids.join(", ")}`;
}

function digestKey(file: DigestFile, hunk: DigestFile["hunks"][number]): string {
  return hunkKey({
    path: file.path,
    oldPath: file.oldPath,
    oldStart: hunk.oldStart,
    newStart: hunk.newStart,
  });
}

function pair(from: string | undefined, to: string | undefined): string {
  return `${shortSha(from ?? "?")} -> ${shortSha(to ?? "?")}`;
}

function count(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}
