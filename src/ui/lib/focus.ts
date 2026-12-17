import { focusAnchor, holdingHunk, noteAnchor, noteLetter } from "../../schema/anchor.ts";
import type { DiffLine, FocusRange, LineNote } from "../../schema/types.ts";
import type { LiveHunk } from "../api.ts";

/** A hunk that opens on its focus ranges. */
export type HunkFocus = {
  /** Index into the file's hunks. */
  hunk: number;
  ranges: FocusRange[];
  /** Indexes into the hunk's lines that the ranges show, ascending. */
  shown: number[];
};

export type LetteredNote = LineNote & { letter: string };

export type LineSpan = { from: number; to: number };

/** What a file with focus ranges renders, top to bottom. */
export type FocusBlock =
  | { kind: "bar"; key: string; hunk: number; focus: HunkFocus; whole: boolean }
  | { kind: "diff"; key: string; patch: string }
  | { kind: "hidden"; key: string; hunk: number; count: number; notes: LetteredNote[] };

export function letterNotes(notes: readonly LineNote[]): LetteredNote[] {
  return notes.map((note, index) => ({ ...note, letter: noteLetter(index) }));
}

export function onFile(
  anchor: { path: string },
  file: { path: string; oldPath?: string },
): boolean {
  return anchor.path === file.path || anchor.path === file.oldPath;
}

/** One entry per hunk that holds a focus range. A range outside every hunk is ignored: git wins. */
export function fileFocus(hunks: readonly LiveHunk[], focus: readonly FocusRange[]): HunkFocus[] {
  const byHunk = new Map<number, HunkFocus>();
  for (const range of focus) {
    const holder = holdingHunk(hunks, focusAnchor(range));
    if (holder === undefined) continue;
    const index = hunks.indexOf(holder);
    const entry = byHunk.get(index) ?? { hunk: index, ranges: [], shown: [] };
    entry.ranges.push(range);
    entry.shown = [...new Set([...entry.shown, ...rangeLines(holder.lines, range)])].sort(
      (a, b) => a - b,
    );
    byHunk.set(index, entry);
  }
  return [...byHunk.values()].sort((a, b) => a.hunk - b.hunk);
}

/**
 * The lines a range names on its side. A change block cut at the range's edge widens to the whole
 * change block when the paired side lies outside the range, so a replacement keeps its old and new
 * lines together.
 */
export function rangeLines(lines: readonly DiffLine[], range: FocusRange): number[] {
  const inside = lines.map((line) => {
    const lineNumber = range.side === "old" ? line.oldNumber : line.newNumber;
    return lineNumber !== null && lineNumber >= range.start && lineNumber <= range.end;
  });
  let first = inside.indexOf(true);
  let last = inside.lastIndexOf(true);
  if (first === -1) return [];
  const changed = (index: number) =>
    lines[index]?.kind !== undefined && lines[index]?.kind !== "ctx";
  const other = range.side === "old" ? "add" : "del";
  const pairs = (from: number, to: number) =>
    lines.slice(from, to + 1).some((line) => line.kind === other);
  let blockStart = first;
  while (changed(first) && changed(blockStart - 1)) blockStart -= 1;
  if (pairs(blockStart, first - 1)) first = blockStart;
  let blockEnd = last;
  while (changed(last) && changed(blockEnd + 1)) blockEnd += 1;
  if (pairs(last + 1, blockEnd)) last = blockEnd;
  return Array.from({ length: last - first + 1 }, (_, offset) => first + offset);
}

const barKey = (hunk: number) => `bar-${hunk}`;
const hiddenPrefix = (hunk: number) => `hidden-${hunk}-`;
const hiddenKey = (hunk: number, from: number) => `${hiddenPrefix(hunk)}${from}`;
const MARK = { ctx: " ", add: "+", del: "-" } as const;

/** A hunk's lines in order: the runs `shown` holds, and the index spans it leaves out. */
function splitParts(shown: readonly number[], length: number) {
  const runs: number[][] = [];
  for (const idx of shown) {
    const run = runs.at(-1);
    if (run !== undefined && run.at(-1) === idx - 1) run.push(idx);
    else runs.push([idx]);
  }
  const out: ({ kind: "run"; run: number[] } | { kind: "cut"; span: LineSpan })[] = [];
  let next = 0;
  for (const run of runs) {
    const first = run[0] ?? next;
    if (first > next) out.push({ kind: "cut", span: { from: next, to: first - 1 } });
    out.push({ kind: "run", run });
    next = (run.at(-1) ?? first) + 1;
  }
  if (next < length) out.push({ kind: "cut", span: { from: next, to: length - 1 } });
  return out;
}

function subHunk(hunk: LiveHunk, run: readonly number[]): string[] {
  const before = hunk.lines.slice(0, run[0] ?? 0);
  const picked = run.flatMap((index) => hunk.lines[index] ?? []);
  const count = (list: readonly DiffLine[], side: "oldNumber" | "newNumber") =>
    list.filter((line) => line[side] !== null).length;
  // An empty side starts on the line before the excerpt, as git writes it. A hunk that is empty on
  // that side already names that line.
  const start = (hStart: number, hLines: number, side: "oldNumber" | "newNumber") => {
    const at = hStart + count(before, side);
    return count(picked, side) === 0 && hLines > 0 ? at - 1 : at;
  };
  return [
    `@@ -${start(hunk.oldStart, hunk.oldLines, "oldNumber")},${count(picked, "oldNumber")} +${start(hunk.newStart, hunk.newLines, "newNumber")},${count(picked, "newNumber")} @@`,
    ...picked.map((line) => `${MARK[line.kind]}${line.text}`),
  ];
}

/**
 * One diff per focused hunk, so each focus bar sits on its hunk. A cut hunk shows its ranges, with
 * a hidden-lines row for each span it left out.
 */
export function focusBlocks(
  patch: string,
  hunks: readonly LiveHunk[],
  focus: readonly HunkFocus[],
  open: ReadonlySet<string>,
  notes: readonly LetteredNote[],
): FocusBlock[] | undefined {
  const lines = patch.replace(/\n$/, "").split("\n");
  const starts = lines.flatMap((line, index) => (line.startsWith("@@ ") ? [index] : []));
  if (focus.length === 0 || starts.length !== hunks.length || starts[0] === undefined) {
    return undefined;
  }
  const header = lines.slice(0, starts[0]);
  const diff = (key: string, body: readonly string[]): FocusBlock => ({
    kind: "diff",
    key,
    patch: `${[...header, ...body].join("\n")}\n`,
  });
  const blocks: FocusBlock[] = [];
  // Hunks with no range read together as one diff, as they do in a file with no focus.
  let plain: string[] = [];
  const flush = (index: number) => {
    if (plain.length > 0) {
      blocks.push(diff(`plain-${index}`, plain));
      plain = [];
    }
  };
  hunks.forEach((hunk, hunkIndex) => {
    const chunk = lines.slice(starts[hunkIndex], starts[hunkIndex + 1] ?? lines.length);
    const entry = focus.find((item) => item.hunk === hunkIndex);
    if (entry === undefined) {
      plain.push(...chunk);
      return;
    }
    flush(hunkIndex);
    const cuts = splitParts(entry.shown, hunk.lines.length).flatMap((part) =>
      part.kind === "cut" ? [part.span] : [],
    );
    const opened = cuts.filter((cut) => open.has(hiddenKey(hunkIndex, cut.from)));
    const shown = [
      ...entry.shown,
      ...opened.flatMap(({ from, to }) =>
        Array.from({ length: to - from + 1 }, (_, offset) => from + offset),
      ),
    ].sort((a, b) => a - b);
    const isWhole =
      open.has(barKey(hunkIndex)) || (opened.length > 0 && opened.length === cuts.length);
    blocks.push({
      kind: "bar",
      key: barKey(hunkIndex),
      hunk: hunkIndex,
      focus: entry,
      whole: isWhole,
    });
    if (isWhole) {
      blocks.push(diff(`hunk-${hunkIndex}`, chunk));
      return;
    }
    for (const part of splitParts(shown, hunk.lines.length)) {
      if (part.kind === "run") {
        blocks.push(diff(`cut-${hunkIndex}-${part.run[0] ?? 0}`, subHunk(hunk, part.run)));
        continue;
      }
      const cutLines = hunk.lines.slice(part.span.from, part.span.to + 1);
      blocks.push({
        kind: "hidden",
        key: hiddenKey(hunkIndex, part.span.from),
        hunk: hunkIndex,
        count: cutLines.length,
        notes: notes.filter(
          (note) =>
            holdingHunk([hunk], noteAnchor(note)) !== undefined &&
            cutLines.some(
              (line) => (note.side === "old" ? line.oldNumber : line.newNumber) === note.line,
            ),
        ),
      });
    }
  });
  flush(hunks.length);
  return blocks;
}

/** The open set after a bar's toggle: it opens the whole hunk, or closes the hunk and its rows. */
export function toggleHunk(
  open: ReadonlySet<string>,
  bar: Extract<FocusBlock, { kind: "bar" }>,
): ReadonlySet<string> {
  if (!bar.whole) return new Set([...open, bar.key]);
  const rows = hiddenPrefix(bar.hunk);
  return new Set([...open].filter((key) => key !== bar.key && !key.startsWith(rows)));
}

const HUNK_HEADER = /^@@ -(\d+)(?:,\d+)? \+(\d+)/;

/**
 * New-side lines between two hunks shown in different blocks, so line numbers never jump with no
 * cue. The key is the block that starts the later hunk, and the row goes above it.
 */
export function hunkGaps(
  blocks: readonly FocusBlock[],
  hunks: readonly LiveHunk[],
): ReadonlyMap<string, LineSpan> {
  const hunkOf = (oldStart: number, newStart: number) =>
    Math.max(
      0,
      hunks.findLastIndex((hunk) => hunk.newStart <= newStart && hunk.oldStart <= oldStart),
    );
  const gaps = new Map<string, LineSpan>();
  let last: number | undefined;
  for (const block of blocks) {
    const indexes =
      block.kind === "diff"
        ? block.patch.split("\n").flatMap((line) => {
            const match = HUNK_HEADER.exec(line);
            return match === null ? [] : [hunkOf(Number(match[1]), Number(match[2]))];
          })
        : [block.hunk];
    const first = indexes[0];
    if (first === undefined) continue;
    if (last !== undefined && first > last) {
      const above = hunks[last];
      const below = hunks[first];
      if (above !== undefined && below !== undefined) {
        // An empty side names the line before it, as git writes it.
        const from = above.newLines === 0 ? above.newStart + 1 : above.newStart + above.newLines;
        const to = (below.newLines === 0 ? below.newStart + 1 : below.newStart) - 1;
        if (to >= from) gaps.set(block.key, { from, to });
      }
    }
    last = Math.max(last ?? first, ...indexes);
  }
  return gaps;
}

/** Digits of the largest line number on either side. */
export function gutterDigits(hunks: readonly LiveHunk[]): number {
  const last = hunks.reduce(
    (max, hunk) =>
      Math.max(max, hunk.oldStart + hunk.oldLines - 1, hunk.newStart + hunk.newLines - 1),
    1,
  );
  return String(last).length;
}
