import type { FocusRange, HunkRef, LineNote, SourceSide } from "./types.ts";

/** A focus range or a note: lines on one side of one file. */
export type LineAnchor = { path: string; side: SourceSide; start: number; end: number };
export type LineSpan = { start: number; end: number };

export const focusAnchor = ({ path, side, start, end }: FocusRange): LineAnchor => ({
  path,
  side,
  start,
  end,
});

export const noteAnchor = ({ path, side, line }: LineNote): LineAnchor => ({
  path,
  side,
  start: line,
  end: line,
});

export function formatAnchor(anchor: LineAnchor): string {
  const lines =
    anchor.start === anchor.end ? String(anchor.start) : `${anchor.start}-${anchor.end}`;
  return `${anchor.path} ${anchor.side}:${lines}`;
}

/** A, B, C: notes are lettered in the order the group lists them. */
export const noteLetter = (index: number) => String.fromCharCode(65 + index);

/** Lines the hunk holds on one side, inclusive. Undefined when that side has none. */
export function hunkSpan(hunk: HunkRef, side: SourceSide): LineSpan | undefined {
  const start = side === "old" ? hunk.oldStart : hunk.newStart;
  const count = side === "old" ? hunk.oldLines : hunk.newLines;
  if (count === 0) return undefined;
  return { start, end: start + count - 1 };
}

/** The hunk whose lines on the anchor's side hold the whole anchor. */
export function holdingHunk<H extends HunkRef>(
  hunks: readonly H[],
  anchor: LineAnchor,
): H | undefined {
  return hunks.find((hunk) => {
    if (hunk.path !== anchor.path && hunk.oldPath !== anchor.path) return false;
    const span = hunkSpan(hunk, anchor.side);
    return span !== undefined && span.start <= anchor.start && anchor.end <= span.end;
  });
}
