import type { DiffFile, LiveHunk } from "../schema/types.ts";

export function lineNumberWidth(hunks: readonly LiveHunk[]): number {
  let max = 0;
  for (const hunk of hunks) {
    const end = Math.max(hunk.oldStart + hunk.oldLines - 1, hunk.newStart + hunk.newLines - 1);
    if (end > max) {
      max = end;
    }
  }
  return String(max).length;
}

export function numberedHunk(hunk: LiveHunk, width: number): string {
  const cell = (n?: number): string => (n === undefined ? "" : String(n)).padStart(width);
  const [header = hunk.header, ...raw] = hunk.patch.replace(/\n$/, "").split("\n");
  let oldNumber = hunk.oldStart;
  let newNumber = hunk.newStart;
  const lines = [header];
  for (const line of raw) {
    const mark = line[0];
    if (mark === "+") {
      lines.push(`${cell()} ${cell(newNumber++)} ${line}`);
    } else if (mark === "-") {
      lines.push(`${cell(oldNumber++)} ${cell()} ${line}`);
    } else if (mark === "\\") {
      lines.push(`${cell()} ${cell()} ${line}`);
    } else {
      lines.push(`${cell(oldNumber++)} ${cell(newNumber++)} ${line}`);
    }
  }
  return lines.join("\n");
}

/**
 * The file header, then each hunk with its old and new line numbers before the diff mark, so a
 * focus range or note copies numbers instead of counting from the `@@` header. Reads the raw hunk
 * text, so git's `\ No newline at end of file` marker stays.
 */
export function numberedPatch(file: DiffFile, hunks: readonly LiveHunk[]): string {
  if (hunks.every((hunk) => hunk.lines.length === 0)) {
    return file.patch;
  }
  const width = lineNumberWidth(hunks);
  const body = hunks.map((hunk) => numberedHunk(hunk, width));
  return `${file.headerPatch}${body.join("\n")}\n`;
}
