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
import {
  shortSha,
  type DiffFile,
  type LiveHunk,
  type ReviewDocument,
  type ReviewGroup,
  type ReviewHunkRef,
  type ReviewSource,
} from "../schema/types.ts";
import { carryAnchors, joinCoverage, type CarriedHunk } from "./coverage.ts";
import { BATCH_CHARS, plural } from "./batch.ts";
import { appendToMap, buildDigest } from "./digest.ts";
import { numberedPatch } from "./show.ts";
import { DRAFT_GROUP_STUB, draftUpdateWhy } from "./draft.ts";

type HunkMatch = { previous: LiveHunk; next: LiveHunk };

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

type GroupRefresh = {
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

/** What the refs of a group alone tell. Its hunks need the coverage of every group. */
type RefChanges = Omit<GroupRefresh, "changed" | "reformatted" | "newHunks">;

type RefreshResult = {
  document: ReviewDocument;
  previous: ReviewSource;
  /** Every path of the previous diff, with the lockfiles and binaries that have no hunks. */
  previousPaths: ReadonlySet<string>;
  delta: HunkDelta;
  groups: GroupRefresh[];
  unchanged: string[];
  update?: { id: string; hunks: LiveHunk[] };
};

type RefreshContext = {
  /** Subjects of commits in the new head that the previous head did not have. */
  commits: string[];
  /** Source ids whose comment pin no longer sits on a live line. */
  stalePins: string[];
  /** Every path whose content differs between the previous head and the new one. */
  editedSinceHead: ReadonlySet<string>;
};

/** A hunk keeps its identity across a push or rebase when its path and its changed lines are the same. */
function contentKey(file: DiffFile, hunk: LiveHunk): string {
  const changedLines = hunk.lines.filter((line) => line.kind !== "ctx");
  const body =
    changedLines.length > 0
      ? changedLines.map((line) => `${line.kind}:${line.text}`).join("\n")
      : file.headerPatch;
  return `${hunk.path}\0${body}`;
}

/** Added text and removed text with every whitespace character dropped. */
function squashedContent(hunk: LiveHunk): string {
  const squashKind = (kind: "add" | "del") =>
    hunk.lines
      .filter((line) => line.kind === kind)
      .map((line) => line.text.replace(/\s+/g, ""))
      .join("");
  return `${squashKind("add")}\0${squashKind("del")}`;
}

function overlapsOldLines(a: LiveHunk, b: LiveHunk): boolean {
  const aEnd = a.oldStart + Math.max(a.oldLines, 1) - 1;
  const bEnd = b.oldStart + Math.max(b.oldLines, 1) - 1;
  return a.oldStart <= bEnd && b.oldStart <= aEnd;
}

function locatedRef(hunk: LiveHunk): LocatedHunkRef {
  return {
    path: hunk.path,
    ...(hunk.oldPath ? { oldPath: hunk.oldPath } : {}),
    oldStart: hunk.oldStart,
    newStart: hunk.newStart,
  };
}

function groupByPath(hunks: readonly LiveHunk[]): Map<string, LiveHunk[]> {
  const byPath = new Map<string, LiveHunk[]>();
  for (const hunk of hunks) {
    appendToMap(byPath, hunk.path, hunk);
  }
  return byPath;
}

export function matchHunks(previous: readonly DiffFile[], next: readonly DiffFile[]): HunkDelta {
  const pool = new Map<string, LiveHunk[]>();
  for (const file of previous) {
    for (const hunk of flattenHunks([file])) {
      appendToMap(pool, contentKey(file, hunk), hunk);
    }
  }

  const same: HunkMatch[] = [];
  const unmatched: LiveHunk[] = [];
  for (const file of next) {
    for (const hunk of flattenHunks([file])) {
      const exactMatch = pool.get(contentKey(file, hunk))?.shift();
      if (exactMatch) same.push({ previous: exactMatch, next: hunk });
      else unmatched.push(hunk);
    }
  }

  const removed = [...pool.values()].flat();
  const changed: HunkMatch[] = [];
  const reformat: HunkMatch[] = [];
  const added: LiveHunk[] = [];

  for (const hunk of unmatched) {
    const matchIndex = removed.findIndex(
      (candidate) => candidate.path === hunk.path && overlapsOldLines(candidate, hunk),
    );
    const previousHunk = removed[matchIndex];
    if (!previousHunk) {
      added.push(hunk);
      continue;
    }

    removed.splice(matchIndex, 1);
    const target = squashedContent(previousHunk) === squashedContent(hunk) ? reformat : changed;
    target.push({ previous: previousHunk, next: hunk });
  }

  return { same, changed, reformat, added, removed };
}

type GroupRefreshLookups = {
  prevLive: readonly LiveHunk[];
  nextByKey: ReadonlyMap<string, LiveHunk>;
  nextByPath: ReadonlyMap<string, readonly LiveHunk[]>;
  carried: ReadonlyMap<string, CarriedHunk>;
  editedPaths: ReadonlySet<string>;
};

function hasGroupChanges(change: GroupRefresh): boolean {
  return (
    change.dropped.length > 0 ||
    change.moved > 0 ||
    change.changed.length > 0 ||
    change.reformatted.length > 0 ||
    change.newHunks.length > 0 ||
    change.droppedAnchors.focus > 0 ||
    change.droppedAnchors.notes > 0 ||
    change.droppedAnchors.fileNotes > 0
  );
}

function refreshGroup(
  group: ReviewGroup,
  lookups: GroupRefreshLookups,
): { nextGroup: ReviewGroup; change: RefChanges } {
  const change: RefChanges = {
    id: group.id,
    dropped: [],
    moved: 0,
    droppedAnchors: { focus: 0, notes: 0, fileNotes: 0 },
    empty: false,
  };

  const keptRefs: ReviewHunkRef[] = [];
  const seenRefs = new Set<string>();
  const keepRef = (ref: ReviewHunkRef) => {
    const key = isLocatedHunkRef(ref) ? hunkKey(ref) : formatStoredHunkRef(ref);
    if (seenRefs.has(key)) return;
    seenRefs.add(key);
    keptRefs.push(ref);
  };

  for (const ref of group.hunkRefs) {
    if (!isDirHunkRef(ref) && isLockfilePath(ref.path)) {
      keepRef(ref);
      continue;
    }

    if (!isLocatedHunkRef(ref)) {
      if ([...lookups.nextByPath.keys()].some((path) => refCoversPath(ref, path))) keepRef(ref);
      else change.dropped.push(ref);
      continue;
    }

    const key = hunkKey(ref);
    if (lookups.carried.has(key)) {
      const target = lookups.carried.get(key);
      if (!target) {
        change.dropped.push(ref);
        continue;
      }
      const nextRef = locatedRef(target.next);
      if (hunkKey(nextRef) !== key) change.moved++;
      keepRef(nextRef);
    } else if (lookups.nextByKey.has(key)) {
      keepRef(ref);
    } else {
      change.dropped.push(ref);
    }
  }

  change.empty = keptRefs.length === 0;

  const { focus: _focus, notes: _notes, fileNotes, ...rest } = group;
  const anchors = carryAnchors(group, lookups.prevLive, lookups.carried);
  const liveFileNotes = Object.entries(fileNotes ?? {}).filter(([path]) =>
    lookups.nextByPath.has(path),
  );
  // A file note describes the whole file, so it holds only while every hunk of that file is the same.
  const keptFileNotes = liveFileNotes.filter(([path]) => !lookups.editedPaths.has(path));
  const droppedFileNotes = liveFileNotes.length - keptFileNotes.length;
  change.droppedAnchors = { ...anchors.changed, fileNotes: droppedFileNotes };

  const nextGroup: ReviewGroup = {
    ...rest,
    ...(anchors.focus.length > 0 ? { focus: anchors.focus } : {}),
    ...(anchors.notes.length > 0 ? { notes: anchors.notes } : {}),
    ...(keptFileNotes.length > 0 ? { fileNotes: Object.fromEntries(keptFileNotes) } : {}),
    hunkRefs: keptRefs,
  };

  return { nextGroup, change };
}

function buildUpdateGroup(
  document: ReviewDocument,
  uncovered: readonly LiveHunk[],
  nextByPath: ReadonlyMap<string, readonly LiveHunk[]>,
): ReviewGroup {
  const existingIds = new Set(document.groups.map((group) => group.id));
  let id = "update";
  for (let suffix = 2; existingIds.has(id); suffix++) {
    id = `update-${suffix}`;
  }

  const refs: ReviewHunkRef[] = [];
  const seen = new Set<string>();
  for (const hunk of uncovered) {
    const singleFileHunk = (nextByPath.get(hunk.path)?.length ?? 0) <= 1 && !hunk.oldPath;
    const ref: ReviewHunkRef = singleFileHunk ? { path: hunk.path } : locatedRef(hunk);
    const key = formatStoredHunkRef(ref);
    if (seen.has(key)) continue;
    seen.add(key);
    refs.push(ref);
  }

  const sinceLabel = document.source.headSha
    ? shortSha(document.source.headSha)
    : "the last review";
  const maxOrder = Math.max(-1, ...document.groups.map((group) => group.suggestedOrder));

  return {
    id,
    title: "Update",
    why: draftUpdateWhy(sinceLabel),
    summary: DRAFT_GROUP_STUB,
    suggestedOrder: maxOrder + 1,
    hunkRefs: refs,
  };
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
  const prevLive = flattenHunks(previous);
  const nextLive = flattenHunks(next);

  const nextByKey = new Map(nextLive.map((hunk) => [hunkKey(hunk), hunk]));
  const nextByPath = groupByPath(nextLive);

  const carried = new Map<string, CarriedHunk>([
    ...delta.same.map(
      (match) => [hunkKey(match.previous), { next: match.next, kind: "same" as const }] as const,
    ),
    ...delta.changed.map(
      (match) => [hunkKey(match.previous), { next: match.next, kind: "changed" as const }] as const,
    ),
    ...delta.reformat.map(
      (match) =>
        [hunkKey(match.previous), { next: match.next, kind: "reformat" as const }] as const,
    ),
    ...delta.removed.map((hunk) => [hunkKey(hunk), undefined] as const),
  ]);

  const editedPaths = new Set(
    [
      ...delta.changed.map((match) => match.next),
      ...delta.reformat.map((match) => match.next),
      ...delta.added,
      ...delta.removed,
    ].map((hunk) => hunk.path),
  );

  const lookups: GroupRefreshLookups = {
    prevLive,
    nextByKey,
    nextByPath,
    carried,
    editedPaths,
  };

  const refreshes = document.groups.map((group) => refreshGroup(group, lookups));
  const nextGroups = refreshes.map(({ nextGroup }) => nextGroup);

  const refreshed: ReviewDocument = { ...document, source, groups: nextGroups };
  const coverage = joinCoverage(refreshed, nextLive);
  const addedKeys = new Set(delta.added.map(hunkKey));
  const changedKeys = new Set(delta.changed.map((match) => hunkKey(match.next)));
  const reformatKeys = new Set(delta.reformat.map((match) => hunkKey(match.next)));

  // Coverage gives each hunk to its most specific ref once, so refs that overlap count it once.
  const changes = refreshes.map(({ change }, index): GroupRefresh => {
    const { hunks = [], dirHunks = [] } = coverage.groups[index] ?? {};
    const within = (keys: ReadonlySet<string>) => hunks.filter((hunk) => keys.has(hunkKey(hunk)));
    return {
      ...change,
      changed: within(changedKeys),
      reformatted: within(reformatKeys),
      newHunks: within(addedKeys).filter((hunk) => !dirHunks.includes(hunk)),
    };
  });
  const groups = changes.filter(hasGroupChanges);
  const unchanged = changes.filter((change) => !hasGroupChanges(change)).map(({ id }) => id);

  const uncoveredByKey = new Map<string, LiveHunk>();
  for (const hunk of coverage.unassigned) {
    uncoveredByKey.set(hunkKey(hunk), hunk);
  }
  // A new hunk under a directory ref goes to update too, so it is read rather than absorbed.
  for (const groupCoverage of coverage.groups) {
    for (const hunk of groupCoverage.dirHunks) {
      if (addedKeys.has(hunkKey(hunk))) uncoveredByKey.set(hunkKey(hunk), hunk);
    }
  }
  const uncovered = [...uncoveredByKey.values()];
  const result: RefreshResult = {
    document: refreshed,
    previous: document.source,
    previousPaths: new Set(previous.map((file) => file.path)),
    delta,
    groups,
    unchanged,
  };

  if (uncovered.length === 0) return result;

  const updateGroup = buildUpdateGroup(document, uncovered, nextByPath);
  return {
    ...result,
    document: { ...refreshed, groups: [...nextGroups, updateGroup] },
    update: { id: updateGroup.id, hunks: uncovered },
  };
}

const countLabel = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;
const shaTransition = (before?: string, after?: string) =>
  `${shortSha(before ?? "?")} -> ${shortSha(after ?? "?")}`;
const quoteShell = (value: string) => `'${value.replaceAll("'", "'\\''")}'`;
const quoteRef = (value: string) =>
  /^[A-Za-z0-9._/@^~-]+$/.test(value) ? value : quoteShell(value);

function hunkStatusTag(
  key: string,
  sameKeys: ReadonlySet<string>,
  changedKeys: ReadonlySet<string>,
  reformatKeys: ReadonlySet<string>,
): string {
  if (sameKeys.has(key)) return "same";
  if (changedKeys.has(key)) return "changed";
  if (reformatKeys.has(key)) return "reformat";
  return "new";
}

function formatGroupRefreshLine(group: GroupRefresh, document: ReviewDocument): string {
  const questionCount = group.empty
    ? 0
    : (document.groups.find((item) => item.id === group.id)?.questions?.length ?? 0);

  let tailNote: string | undefined;
  if (group.empty) tailNote = "now empty";
  else if (questionCount > 0) tailNote = `${countLabel(questionCount, "question")} to re-check`;

  const parts = [
    group.changed.length ? `${countLabel(group.changed.length, "hunk")} changed` : undefined,
    group.reformatted.length
      ? `${countLabel(group.reformatted.length, "hunk")} reformatted`
      : undefined,
    group.newHunks.length ? countLabel(group.newHunks.length, "new hunk") : undefined,
    group.droppedAnchors.focus
      ? `${countLabel(group.droppedAnchors.focus, "focus range")} dropped`
      : undefined,
    group.droppedAnchors.notes
      ? `${countLabel(group.droppedAnchors.notes, "note")} dropped`
      : undefined,
    group.droppedAnchors.fileNotes
      ? `${countLabel(group.droppedAnchors.fileNotes, "file note")} dropped`
      : undefined,
    group.dropped.length ? `${countLabel(group.dropped.length, "ref")} gone` : undefined,
    group.moved ? `${countLabel(group.moved, "ref")} re-pointed` : undefined,
    tailNote,
  ];

  return `- ${group.id}: ${parts.filter(Boolean).join(" · ")}`;
}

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
  const { previous, previousPaths, document, delta } = result;
  const { source } = document;

  const addedByPath = groupByPath(delta.added);
  const changedByPath = groupByPath([
    ...delta.changed.map((match) => match.next),
    ...delta.reformat.map((match) => match.next),
  ]);
  const removedByPath = groupByPath(delta.removed);

  const digests = buildDigest(next).files;
  const nextPaths = new Set(next.map((file) => file.path));
  const gonePaths = [...previousPaths].filter((path) => !nextPaths.has(path));
  const changedFiles = digests.filter(
    (file) =>
      addedByPath.has(file.path) || changedByPath.has(file.path) || removedByPath.has(file.path),
  );
  const freshFiles = changedFiles.filter((file) => !previousPaths.has(file.path));
  // Lockfiles and binaries have no hunks to match, so only their content tells an edit.
  const hunkless = next.filter((file) => flattenHunks([file]).length === 0);
  const freshHunkless = hunkless.filter((file) => !previousPaths.has(file.path));
  const editedHunkless = hunkless.filter(
    (file) => previousPaths.has(file.path) && context.editedSinceHead.has(file.path),
  );
  const listedHunkless = [...freshHunkless, ...editedHunkless];
  const sameCount = digests.filter(
    (file) =>
      !changedFiles.includes(file) && !listedHunkless.some((listed) => listed.path === file.path),
  ).length;

  const rangeLabelText = source.range ?? `${source.baseRef}...${source.headRef}`;
  const baseStatus =
    previous.baseSha === source.baseSha
      ? "base unchanged"
      : `base ${shaTransition(previous.baseSha, source.baseSha)}`;
  const header = [
    `# Refresh ${rangeLabelText} — head ${shaTransition(previous.headSha, source.headSha)} · ${baseStatus}`,
    `# ${countLabel(changedFiles.length - freshFiles.length + editedHunkless.length, "file")} changed · ${freshFiles.length + freshHunkless.length} new · ${gonePaths.length} gone · ${sameCount} same`,
  ];

  const lines: string[] = [];
  if (context.commits.length > 0) {
    lines.push(
      `Commits since ${shortSha(previous.headSha ?? "")}:`,
      ...context.commits.map((subject) => `- ${subject}`),
    );
  }

  const coverage = joinCoverage(document, flattenHunks(next));
  const sameKeys = new Set(delta.same.map((match) => hunkKey(match.next)));
  const changedKeys = new Set(delta.changed.map((match) => hunkKey(match.next)));
  const reformatKeys = new Set(delta.reformat.map((match) => hunkKey(match.next)));

  if (changedFiles.length + gonePaths.length + listedHunkless.length > 0) lines.push("Files:");

  for (const file of changedFiles) {
    const digestKey = (hunk: { oldStart: number; newStart: number }) =>
      hunkKey({
        path: file.path,
        oldPath: file.oldPath,
        oldStart: hunk.oldStart,
        newStart: hunk.newStart,
      });

    const removed = removedByPath.get(file.path) ?? [];
    const symbols = [
      ...new Set(
        file.hunks.filter((hunk) => !sameKeys.has(digestKey(hunk))).flatMap((hunk) => hunk.symbols),
      ),
    ];
    const groupIds = coverage.groups
      .filter((entry) => entry.hunks.some((hunk) => hunk.path === file.path))
      .map((entry) => entry.group.id);
    const isNewFile = !previousPaths.has(file.path);

    const fileParts = [
      `- ${file.path}`,
      `${file.status} +${file.added}/-${file.removed}`,
      file.kind,
      file.oldPath ? `was ${file.oldPath}` : undefined,
      isNewFile
        ? "new"
        : `hunks: ${file.hunks.map((hunk) => `${hunk.ref} ${hunkStatusTag(digestKey(hunk), sameKeys, changedKeys, reformatKeys)}`).join(", ")}`,
      !isNewFile && removed.length > 0
        ? `gone: ${removed.map((hunk) => formatStoredHunkRef(toHunkRef(hunk))).join(", ")}`
        : undefined,
      symbols.length > 0 ? `symbols: ${symbols.join(", ")}` : undefined,
      groupIds.length > 0 ? `in ${groupIds.join(", ")}` : undefined,
    ];
    lines.push(fileParts.filter(Boolean).join(" · "));
  }

  for (const file of listedHunkless) {
    const kind = isLockfilePath(file.path) ? "lockfile" : "binary";
    lines.push(`- ${file.path} · ${kind} ${previousPaths.has(file.path) ? "changed" : "new"}`);
  }

  for (const path of gonePaths) {
    const previousGroupIds = result.groups
      .filter((group) =>
        group.dropped.some((ref) =>
          isDirHunkRef(ref) ? refCoversPath(ref, path) : ref.path === path,
        ),
      )
      .map((group) => group.id);
    const goneParts = [
      `- ${path}`,
      "gone",
      ...(previousGroupIds.length > 0 ? [`was in ${previousGroupIds.join(", ")}`] : []),
    ];
    lines.push(goneParts.join(" · "));
  }

  lines.push("Groups:");
  for (const group of result.groups) {
    lines.push(formatGroupRefreshLine(group, document));
  }
  if (result.update) {
    lines.push(
      `- ${result.update.id}: draft · ${countLabel(result.update.hunks.length, "uncovered hunk")}`,
    );
  }
  if (result.unchanged.length > 0) {
    lines.push(`- same: ${result.unchanged.join(", ")}`);
  }
  if (context.stalePins.length > 0) {
    lines.push(`Pins off a live line: ${context.stalePins.join(", ")}`);
  }
  const legacyLine = legacyLookForLine(document);
  if (legacyLine) lines.push(legacyLine);

  const deltaKeys = new Set([
    ...delta.added.map(hunkKey),
    ...delta.changed.map((match) => hunkKey(match.next)),
  ]);
  const deltaEntries =
    deltaKeys.size === 0
      ? []
      : next.flatMap((file) => {
          if (isLockfilePath(file.path) || file.binary || file.image || file.generated) return [];
          const hunks = file.hunks.filter((hunk) => deltaKeys.has(hunkKey(hunk)));
          if (hunks.length === 0) return [];
          return [{ file, hunks, wholeFile: hunks.length === file.hunks.length }];
        });

  if (deltaEntries.length === 0) return [...header, ...lines].join("\n");

  const hunkCount = deltaEntries.reduce((sum, entry) => sum + entry.hunks.length, 0);
  const changedLineCount = deltaEntries.reduce(
    (sum, entry) =>
      sum +
      entry.hunks.reduce(
        (hunkSum, hunk) => hunkSum + hunk.lines.filter((line) => line.kind !== "ctx").length,
        0,
      ),
    0,
  );
  const summary = `${plural(hunkCount, "hunk")} in ${plural(deltaEntries.length, "file")} · ${plural(changedLineCount, "changed line")}`;
  const inlinePatch = [
    `# Delta · ${summary}`,
    ...deltaEntries.map((entry) => numberedPatch(entry.file, entry.hunks)),
    "# End of delta",
  ].join("\n");
  const combined = `${[...header, `read: inline · ${summary}`, ...lines].join("\n")}\n\n${inlinePatch}`;
  if (combined.length <= budget) return combined;

  const flags = deltaEntries.flatMap((entry) => {
    if (entry.wholeFile && !entry.file.oldPath) {
      return [`--file ${quoteShell(entry.file.path)}`];
    }
    return entry.hunks.map((hunk) => {
      const normalized =
        !hunk.oldPath && entry.file.oldPath ? { ...hunk, oldPath: entry.file.oldPath } : hunk;
      return `--hunk ${quoteShell(formatStoredHunkRef(locatedRef(normalized)))}`;
    });
  });

  const baseArg = quoteRef(source.baseSha ?? source.baseRef);
  const headArg = quoteRef(source.headSha ?? source.headRef);
  return [
    ...header,
    ...lines,
    "",
    `read: show --base ${baseArg} --head ${headArg} ${flags.join(" ")}`,
  ].join("\n");
}

/** Names the groups that still hold the old group lookFor. */
export function legacyLookForLine(doc: ReviewDocument): string | undefined {
  const ids = doc.groups
    .filter((group) => group.legacyLookFor !== undefined)
    .map((group) => group.id);
  return ids.length > 0 ? `lookFor to convert to attention: ${ids.join(", ")}` : undefined;
}
