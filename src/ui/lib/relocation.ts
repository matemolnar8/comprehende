import { basename, type DiffLine, type Relocation } from "../../schema/types.ts";

export type RelocationWord = "Copied" | "Moved" | "Renamed";

export function relocationWord(file: {
  path: string;
  oldPath?: string;
  relocation?: Relocation;
}): RelocationWord | undefined {
  if (file.relocation === undefined) return undefined;
  if (file.relocation.kind === "copy") return "Copied";
  return file.oldPath !== undefined &&
    file.oldPath !== file.path &&
    basename(file.oldPath) === basename(file.path)
    ? "Moved"
    : "Renamed";
}

/** A rename or copy with no added or removed lines. The header is the whole change. */
export function isPureRelocation(file: {
  kind: string;
  added: number;
  removed: number;
  relocation?: Relocation;
}): boolean {
  return (
    file.kind === "text" && file.relocation !== undefined && file.added === 0 && file.removed === 0
  );
}

export type MovedMark = {
  side: "old" | "new";
  /** First line of the block. */
  line: number;
  /** Last line of the block. */
  end: number;
  /** The line the chip hangs under: the line before the block, else the block's first line. */
  anchor: number;
  peerPath: string;
  peerLine: number;
};

/** "Lines 2–6 moved to" and the peer path, which the chip sets in mono. A move inside the file names only the line. */
export type MovedLabel = { text: string; path?: string };

function diffLineSide(line: DiffLine): { side: "old" | "new"; lineNumber: number } | undefined {
  if (line.kind === "add" && line.newNumber !== null) {
    return { side: "new", lineNumber: line.newNumber };
  }
  if (line.kind === "del" && line.oldNumber !== null) {
    return { side: "old", lineNumber: line.oldNumber };
  }
  return undefined;
}

/** One mark per contiguous moved block. */
export function movedMarks(hunks: readonly { lines: readonly DiffLine[] }[]): MovedMark[] {
  const marks: MovedMark[] = [];
  for (const hunk of hunks) {
    let open: MovedMark | undefined;
    hunk.lines.forEach((line, index) => {
      const positioned = diffLineSide(line);
      if (line.moved === undefined || positioned === undefined) {
        open = undefined;
        return;
      }
      const { side, lineNumber } = positioned;
      if (
        open !== undefined &&
        open.side === side &&
        open.peerPath === line.moved.path &&
        lineNumber === open.end + 1 &&
        line.moved.line === open.peerLine + (open.end - open.line) + 1
      ) {
        open.end = lineNumber;
        return;
      }
      const before = hunk.lines[index - 1];
      let anchor: number | null = null;
      if (before !== undefined) {
        anchor = side === "new" ? before.newNumber : before.oldNumber;
      }
      open = {
        side,
        line: lineNumber,
        end: lineNumber,
        anchor: anchor ?? lineNumber,
        peerPath: line.moved.path,
        peerLine: line.moved.line,
      };
      marks.push(open);
    });
  }
  return marks;
}

export function movedMarkLabel(filePath: string, mark: MovedMark): MovedLabel {
  const lines = mark.line === mark.end ? `Line ${mark.line}` : `Lines ${mark.line}–${mark.end}`;
  const text = `${lines} moved ${mark.side === "new" ? "from" : "to"}`;
  return mark.peerPath === filePath
    ? { text: `${text} line ${mark.peerLine}` }
    : { text, path: `${mark.peerPath}:${mark.peerLine}` };
}
