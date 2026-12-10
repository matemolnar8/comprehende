import type { DiffFile, FileStatus, LiveHunk } from "../schema/types.ts";

export type NumberingMode = "both" | "new" | "old";

export type NumberedLine = {
  text: string;
  changed: boolean;
};

export type NumberedHunkLines = {
  header: string;
  lines: NumberedLine[];
};

export function numberingMode(status: FileStatus): NumberingMode {
  if (status === "added") {
    return "new";
  }
  if (status === "deleted") {
    return "old";
  }
  return "both";
}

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

export function numberedHunkLines(
  hunk: LiveHunk,
  width: number,
  mode: NumberingMode = "both",
): NumberedHunkLines {
  const cell = (n?: number): string => (n === undefined ? "" : String(n)).padStart(width);
  const [header = hunk.header, ...raw] = hunk.patch.replace(/\n$/, "").split("\n");
  let oldNumber = hunk.oldStart;
  let newNumber = hunk.newStart;
  const lines: NumberedLine[] = [];
  for (const line of raw) {
    const mark = line[0];
    if (mode === "new") {
      if (mark === "+") {
        lines.push({ text: `${cell(newNumber++)} ${line}`, changed: true });
      } else if (mark === "\\") {
        lines.push({ text: `${cell()} ${line}`, changed: false });
      } else if (mark === "-") {
        lines.push({ text: `${cell()} ${line}`, changed: true });
      } else {
        lines.push({ text: `${cell(newNumber++)} ${line}`, changed: false });
      }
    } else if (mode === "old") {
      if (mark === "-") {
        lines.push({ text: `${cell(oldNumber++)} ${line}`, changed: true });
      } else if (mark === "\\") {
        lines.push({ text: `${cell()} ${line}`, changed: false });
      } else if (mark === "+") {
        lines.push({ text: `${cell()} ${line}`, changed: true });
      } else {
        lines.push({ text: `${cell(oldNumber++)} ${line}`, changed: false });
      }
    } else if (mark === "+") {
      lines.push({ text: `${cell()} ${cell(newNumber++)} ${line}`, changed: true });
    } else if (mark === "-") {
      lines.push({ text: `${cell(oldNumber++)} ${cell()} ${line}`, changed: true });
    } else if (mark === "\\") {
      lines.push({ text: `${cell()} ${cell()} ${line}`, changed: false });
    } else {
      lines.push({ text: `${cell(oldNumber++)} ${cell(newNumber++)} ${line}`, changed: false });
    }
  }
  return { header, lines };
}

export function numberedHunk(hunk: LiveHunk, width: number, mode: NumberingMode = "both"): string {
  const { header, lines } = numberedHunkLines(hunk, width, mode);
  if (lines.length === 0) {
    return header;
  }
  return `${header}\n${lines.map((line) => line.text).join("\n")}`;
}

/**
 * The file header, then each hunk with its line numbers before the diff mark, so a focus range
 * or note copies numbers instead of counting from the `@@` header. Pure-added and pure-deleted
 * files print one column instead of a blank partner column. Reads the raw hunk text, so git's
 * `\ No newline at end of file` marker stays.
 */
export function numberedPatch(file: DiffFile, hunks: readonly LiveHunk[]): string {
  if (hunks.every((hunk) => hunk.lines.length === 0)) {
    return file.patch;
  }
  const width = lineNumberWidth(hunks);
  const mode = numberingMode(file.status);
  const body = hunks.map((hunk) => numberedHunk(hunk, width, mode));
  return `${file.headerPatch}${body.join("\n")}\n`;
}
