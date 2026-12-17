import type { DiffFile, FileStatus, LiveHunk } from "../schema/types.ts";

export type NumberingMode = "both" | "new" | "old";
export type NumberedLine = { text: string; changed: boolean };
export type NumberedHunkLines = { header: string; lines: NumberedLine[] };

export function numberingMode(status: FileStatus): NumberingMode {
  if (status === "added") return "new";
  if (status === "deleted") return "old";
  return "both";
}

export function lineNumberWidth(hunks: readonly LiveHunk[]): number {
  const maxLine = hunks.reduce(
    (max, hunk) =>
      Math.max(max, hunk.oldStart + hunk.oldLines - 1, hunk.newStart + hunk.newLines - 1),
    0,
  );
  return String(maxLine).length;
}

export function numberedHunkLines(
  hunk: LiveHunk,
  width: number,
  mode: NumberingMode = "both",
): NumberedHunkLines {
  const formatCell = (num?: number) => (num === undefined ? "" : String(num)).padStart(width);
  const [header = hunk.header, ...rawLines] = hunk.patch.replace(/\n$/, "").split("\n");

  let oldNo = hunk.oldStart;
  let newNo = hunk.newStart;

  const lines = rawLines.map((line) => {
    const marker = line[0];
    const oldVal = marker === "-" || (marker !== "+" && marker !== "\\") ? oldNo++ : undefined;
    const newVal = marker === "+" || (marker !== "-" && marker !== "\\") ? newNo++ : undefined;

    let prefix: string;
    if (mode === "new") prefix = formatCell(newVal);
    else if (mode === "old") prefix = formatCell(oldVal);
    else prefix = `${formatCell(oldVal)} ${formatCell(newVal)}`;

    return { text: `${prefix} ${line}`, changed: marker === "+" || marker === "-" };
  });

  return { header, lines };
}

export function numberedHunk(hunk: LiveHunk, width: number, mode: NumberingMode = "both"): string {
  const { header, lines } = numberedHunkLines(hunk, width, mode);
  if (lines.length === 0) return header;
  return `${header}\n${lines.map((line) => line.text).join("\n")}`;
}

/**
 * The file header, then each hunk with its line numbers before the diff mark, so a focus range
 * or note copies numbers instead of counting from the `@@` header. Pure-added and pure-deleted
 * files print one column instead of a blank partner column. Reads the raw hunk text, so git's
 * `\ No newline at end of file` marker stays.
 */
export function numberedPatch(file: DiffFile, hunks: readonly LiveHunk[]): string {
  if (hunks.every((hunk) => hunk.lines.length === 0)) return file.patch;
  const width = lineNumberWidth(hunks);
  const mode = numberingMode(file.status);
  return `${file.headerPatch}${hunks.map((hunk) => numberedHunk(hunk, width, mode)).join("\n")}\n`;
}
