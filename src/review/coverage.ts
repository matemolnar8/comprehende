import { showFile } from "../git/blob.ts";
import {
  flattenHunks,
  readDiff,
  resolveSource,
  toHunkRef,
  type ReadDiffOptions,
} from "../git/diff.ts";
import {
  focusAnchor,
  formatAnchor,
  holdingHunk,
  hunkSpan,
  noteAnchor,
  type LineAnchor,
} from "../schema/anchor.ts";
import {
  formatStoredHunkRef,
  hunkKey,
  isDirHunkRef,
  isLocatedHunkRef,
  refCoversPath,
  type FileHunkRef,
  type LocatedHunkRef,
} from "../schema/identity.ts";
import { isLockfilePath } from "../schema/lockfile.ts";
import { isLinePinned, textLineCount } from "../schema/source.ts";
import type {
  DiffFile,
  FocusRange,
  LineNote,
  LiveHunk,
  ReviewDocument,
  ReviewGroup,
  ReviewHunkRef,
  SourceSide,
} from "../schema/types.ts";
import { buildDigest, isMechanicalFile } from "./digest.ts";

export type GroupCoverage = {
  group: ReviewGroup;
  hunks: LiveHunk[];
  /** The hunks this group holds only through a directory ref. */
  dirHunks: LiveHunk[];
  stale: ReviewHunkRef[];
};

export type ReviewCoverage = {
  groups: GroupCoverage[];
  unassigned: LiveHunk[];
  stale: ReviewHunkRef[];
  liveByPath: ReadonlyMap<string, readonly LiveHunk[]>;
  totalHunks: number;
  assignedHunks: number;
};

/** Where a previous hunk went: same changed lines, or edited in place. Undefined when gone. */
export type CarriedHunk = { next: LiveHunk; kind: "same" | "changed" | "reformat" } | undefined;

export type CarriedAnchors = {
  focus: FocusRange[];
  notes: LineNote[];
  /** Ranges and notes dropped because their hunk was edited. */
  changed: { focus: number; notes: number };
};

export type StaleCommentPin = { id: string; path: string; side: SourceSide; line: number };

function appendToMap<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

/** True when any group references a directory (so `dirRefErrors` needs moved and generated flags). */
export const documentHasDirRef = (doc: ReviewDocument) =>
  doc.groups.some((group) => group.hunkRefs.some(isDirHunkRef));

/**
 * Read the live diff for `document` and join hunk coverage.
 * Defaults to `moved: true` (for UI moved-line highlights) and `generated: documentHasDirRef(document)`
 * (needed when `dirRefErrors` inspects directory refs). Callers that compute live diff buckets or
 * skippable flags pass `{ generated: true }`; callers that do not render moved lines can pass
 * `{ moved: documentHasDirRef(document) }`.
 */
export async function coverReview(
  cwd: string,
  document: ReviewDocument,
  pin?: { baseSha: string; headSha: string },
  options?: ReadDiffOptions,
) {
  const range = pin ?? (await resolveSource(cwd, document.source.baseRef, document.source.headRef));
  const files = await readDiff(cwd, range.baseSha, range.headSha, {
    moved: options?.moved ?? true,
    generated: options?.generated ?? documentHasDirRef(document),
  });
  return { files, coverage: joinCoverage(document, flattenHunks(files)) };
}

export function joinCoverage(document: ReviewDocument, live: LiveHunk[]): ReviewCoverage {
  const liveByKey = new Map<string, LiveHunk>();
  const liveByPath = new Map<string, LiveHunk[]>();
  for (const hunk of live) {
    liveByKey.set(hunkKey(hunk), hunk);
    appendToMap(liveByPath, hunk.path, hunk);
  }

  const refMatches = (ref: FileHunkRef | LocatedHunkRef): LiveHunk[] => {
    if (!isLocatedHunkRef(ref)) return liveByPath.get(ref.path) ?? [];
    const match = liveByKey.get(hunkKey(ref));
    return match ? [match] : [];
  };

  const namedKeys = new Set<string>();
  const dirRefs: string[] = [];
  for (const group of document.groups) {
    for (const ref of group.hunkRefs) {
      if (isDirHunkRef(ref)) {
        dirRefs.push(ref.dir);
      } else {
        for (const hunk of refMatches(ref)) namedKeys.add(hunkKey(hunk));
      }
    }
  }

  // The most specific ref wins: a directory ref holds a hunk only when no path or hunk ref in any
  // group names it, and then only the deepest directory ref above it does. Keys are hunk keys.
  const dirByHunkKey = new Map<string, string>();
  if (dirRefs.length > 0) {
    for (const hunk of live) {
      const key = hunkKey(hunk);
      if (namedKeys.has(key) || isLockfilePath(hunk.path)) continue;

      let deepestDir: string | undefined;
      for (const dir of dirRefs) {
        if (!refCoversPath({ dir }, hunk.path)) continue;
        if (deepestDir === undefined || dir.length > deepestDir.length) {
          deepestDir = dir;
        }
      }
      if (deepestDir !== undefined) dirByHunkKey.set(key, deepestDir);
    }
  }

  const assignedKeys = new Set<string>();
  const allStale: ReviewHunkRef[] = [];

  const groups = document.groups.map((group) => {
    const hunks: LiveHunk[] = [];
    const dirHunks: LiveHunk[] = [];
    const stale: ReviewHunkRef[] = [];
    const seen = new Set<string>();

    for (const ref of group.hunkRefs) {
      if (!isDirHunkRef(ref) && isLockfilePath(ref.path)) continue;

      const matches = isDirHunkRef(ref)
        ? live.filter((hunk) => dirByHunkKey.get(hunkKey(hunk)) === ref.dir)
        : refMatches(ref);
      if (isDirHunkRef(ref)) dirHunks.push(...matches);

      if (matches.length === 0) {
        stale.push(ref);
        allStale.push(ref);
        continue;
      }

      for (const match of matches) {
        const key = hunkKey(match);
        assignedKeys.add(key);
        if (!seen.has(key)) {
          seen.add(key);
          hunks.push(match);
        }
      }
    }

    return { group, hunks, dirHunks, stale };
  });

  return {
    groups,
    unassigned: live.filter((hunk) => !assignedKeys.has(hunkKey(hunk))),
    stale: allStale,
    liveByPath,
    totalHunks: live.length,
    assignedHunks: assignedKeys.size,
  };
}

function candidateHunksForStaleRef(
  ref: ReviewHunkRef,
  liveByPath: ReadonlyMap<string, readonly LiveHunk[]>,
  byOldPath: ReadonlyMap<string, readonly LiveHunk[]>,
): readonly LiveHunk[] {
  if (isDirHunkRef(ref)) return [];

  const byPath = liveByPath.get(ref.path) ?? byOldPath.get(ref.path);
  if (byPath) return byPath;

  if (isLocatedHunkRef(ref) && ref.oldPath) {
    return liveByPath.get(ref.oldPath) ?? byOldPath.get(ref.oldPath) ?? [];
  }

  return [];
}

function formatStaleRefLine(
  ref: ReviewHunkRef,
  liveByPath: ReadonlyMap<string, readonly LiveHunk[]>,
  byOldPath: ReadonlyMap<string, readonly LiveHunk[]>,
): string {
  const label = formatStoredHunkRef(ref);
  const candidates = candidateHunksForStaleRef(ref, liveByPath, byOldPath);
  if (candidates.length === 0) return `  ${label}`;

  const ordered = isLocatedHunkRef(ref)
    ? candidates
        .slice()
        .sort(
          (a, b) =>
            Math.abs(a.newStart - ref.newStart) - Math.abs(b.newStart - ref.newStart) ||
            a.newStart - b.newStart,
        )
    : candidates;

  const shown = ordered.slice(0, 5).map((hunk) => formatStoredHunkRef(toHunkRef(hunk)));
  const overflow = ordered.length > shown.length ? `, +${ordered.length - shown.length} more` : "";
  return `  ${label} · live: ${shown.join(", ")}${overflow}`;
}

export function coverageErrors(coverage: ReviewCoverage): string[] {
  const errors: string[] = [];

  if (coverage.unassigned.length > 0) {
    const listed = coverage.unassigned
      .map((hunk) => `  ${formatStoredHunkRef(toHunkRef(hunk))}`)
      .join("\n");
    errors.push(
      `coverage: ${coverage.unassigned.length} hunk(s) are not referenced by any group:\n${listed}`,
    );
  }

  if (coverage.stale.length > 0) {
    const byOldPath = new Map<string, LiveHunk[]>();
    for (const hunks of coverage.liveByPath.values()) {
      for (const hunk of hunks) {
        if (hunk.oldPath) appendToMap(byOldPath, hunk.oldPath, hunk);
      }
    }

    const formatted = coverage.stale
      .map((ref) => formatStaleRefLine(ref, coverage.liveByPath, byOldPath))
      .join("\n");
    errors.push(
      `stale: ${coverage.stale.length} ref(s) do not match the live git diff:\n${formatted}`,
    );
  }

  return errors;
}

/**
 * A directory ref stands for mechanical files only. Each other file under it needs a path ref
 * in the group of its concern, which takes it out of the directory ref.
 */
export function dirRefErrors(coverage: ReviewCoverage, files: readonly DiffFile[]): string[] {
  if (coverage.groups.every((entry) => entry.dirHunks.length === 0)) return [];
  const digests = new Map(buildDigest(files).files.map((file) => [file.path, file]));

  return coverage.groups.flatMap(({ group, dirHunks }) => {
    const nonMechanicalPaths = [
      ...new Set(
        dirHunks
          .map((hunk) => hunk.path)
          .filter((path) => {
            const digest = digests.get(path);
            return digest !== undefined && !isMechanicalFile(digest);
          }),
      ),
    ];
    if (nonMechanicalPaths.length === 0) return [];
    const listed = nonMechanicalPaths.map((path) => `  ${path}`).join("\n");
    return [
      `dir ref: group ${group.id} holds files that are not mechanical through a directory ref. Name each path in the group of its concern:\n${listed}`,
    ];
  });
}

/** One error that lists every focus range and note outside the live hunks of its group. */
export function anchorErrors(coverage: ReviewCoverage): string[] {
  const lines: string[] = [];

  for (const { group, hunks } of coverage.groups) {
    const checkAnchor = (where: string, anchor: LineAnchor) => {
      if (holdingHunk(hunks, anchor)) return;
      const spans = hunks
        .filter((hunk) => hunk.path === anchor.path || hunk.oldPath === anchor.path)
        .map((hunk) => hunkSpan(hunk, anchor.side))
        .filter((span) => span !== undefined)
        .map((span) => `${span.start}-${span.end}`);

      const detail =
        spans.length > 0
          ? `group hunks on ${anchor.side}: ${spans.join(", ")}`
          : "this group has no hunk on that side of that path";
      lines.push(`  ${group.id} ${where} ${formatAnchor(anchor)} · ${detail}`);
    };

    group.focus?.forEach((range, index) => checkAnchor(`focus[${index}]`, focusAnchor(range)));
    group.notes?.forEach((note, index) => checkAnchor(`notes[${index}]`, noteAnchor(note)));
  }

  if (lines.length === 0) return [];
  return [
    `anchor: ${lines.length} focus range(s) or note(s) do not sit inside one live hunk of their group. Copy line numbers from show:\n${lines.join("\n")}`,
  ];
}

/** One error that lists every file note whose path is not a file of its group. */
export function fileNoteErrors(coverage: ReviewCoverage): string[] {
  const lines: string[] = [];

  for (const { group, hunks } of coverage.groups) {
    const coveredPaths = new Set(hunks.map((hunk) => hunk.path));
    for (const path of Object.keys(group.fileNotes ?? {})) {
      if (!coveredPaths.has(path)) lines.push(`  ${group.id} fileNotes "${path}"`);
    }
  }

  if (lines.length === 0) return [];
  return [
    `fileNotes: ${lines.length} note(s) name a path that is not a file of their group. Key each note by the head path of a file the group covers:\n${lines.join("\n")}`,
  ];
}

/**
 * First changed line on one side. A `same` hunk can gain or lose leading context near the top of
 * a file, so its start line alone does not say how far its lines moved.
 */
function firstChangedLineNumber(hunk: LiveHunk, side: SourceSide): number {
  const targetKind = side === "old" ? "del" : "add";
  const line = hunk.lines.find((entry) => entry.kind === targetKind);
  if (side === "old") return line?.oldNumber ?? hunk.oldStart;
  return line?.newNumber ?? hunk.newStart;
}

/**
 * Ranges and notes follow their hunk: a `same` hunk shifts them, an edited one drops them, and
 * so does a hunk that left the diff. A shift onto context the `same` hunk no longer shows drops
 * the anchor too, and counts it with the edited ones.
 */
export function carryAnchors(
  group: Pick<ReviewGroup, "focus" | "notes">,
  previous: readonly LiveHunk[],
  carried: ReadonlyMap<string, CarriedHunk>,
): CarriedAnchors {
  const changed = { focus: 0, notes: 0 };

  const shiftFor = (anchor: LineAnchor, kind: keyof typeof changed): number | undefined => {
    const from = holdingHunk(previous, anchor);
    const target = from ? carried.get(hunkKey(from)) : undefined;
    if (!from || !target) return undefined;

    const shift =
      firstChangedLineNumber(target.next, anchor.side) - firstChangedLineNumber(from, anchor.side);
    const shiftedAnchor: LineAnchor = {
      ...anchor,
      start: anchor.start + shift,
      end: anchor.end + shift,
    };
    if (target.kind !== "same" || !holdingHunk([target.next], shiftedAnchor)) {
      changed[kind] += 1;
      return undefined;
    }
    return shift;
  };

  const focus: FocusRange[] = [];
  for (const range of group.focus ?? []) {
    const shift = shiftFor(focusAnchor(range), "focus");
    if (shift !== undefined) {
      focus.push({ ...range, start: range.start + shift, end: range.end + shift });
    }
  }

  const notes: LineNote[] = [];
  for (const note of group.notes ?? []) {
    const shift = shiftFor(noteAnchor(note), "notes");
    if (shift !== undefined) {
      notes.push({ ...note, line: note.line + shift });
    }
  }

  return { focus, notes, changed };
}

export async function staleCommentPins(
  cwd: string,
  document: ReviewDocument,
  range: { baseSha: string; headSha: string },
): Promise<StaleCommentPin[]> {
  const pinned = (document.sources ?? []).filter(isLinePinned);
  const cache = new Map<string, Promise<number | undefined>>();

  const lineCountOf = (sha: string, path: string): Promise<number | undefined> => {
    const key = `${sha}\0${path}`;
    const cached = cache.get(key);
    if (cached) return cached;
    const promise = showFile(cwd, sha, path).then(textLineCount, () => undefined);
    cache.set(key, promise);
    return promise;
  };

  const valid = await Promise.all(
    pinned.map(async (source) => {
      const sha = source.side === "old" ? range.baseSha : range.headSha;
      const lineCount = await lineCountOf(sha, source.path);
      return lineCount !== undefined && source.line >= 1 && source.line <= lineCount;
    }),
  );

  return pinned
    .filter((_, index) => !valid[index])
    .map(({ id, path, side, line }) => ({ id, path, side, line }));
}

export function commentPinErrors(pins: readonly StaleCommentPin[]): string[] {
  if (pins.length === 0) return [];
  const listed = pins.map((pin) => `  ${pin.id} ${pin.path} ${pin.side}:${pin.line}`).join("\n");
  return [`stale: ${pins.length} comment pin(s) do not match live git:\n${listed}`];
}
