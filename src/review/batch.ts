import { isLockfilePath } from "../schema/lockfile.ts";
import type { DiffFile } from "../schema/types.ts";
import { buildDigest, type ChangeDigest, type DigestFile } from "./digest.ts";
import { lineNumberWidth, numberedHunk, numberedPatch } from "./show.ts";
import { guessSize, type SizeGuess } from "./size.ts";

/** Room under the smallest agent tool-result cap (Claude Code cuts Bash output at 30,000 chars). */
export const BATCH_CHARS = 25_000;

/** Above this many skipped files, batch 1 prints a count per reason instead of one line each. */
const MAX_SKIPPED_LINES = 20;

export type SkipReason =
  | { kind: "lockfile" | "binary" | "image" | "rename" | "copy" | "move" | "generated" }
  | { kind: "mirror"; of: string };

export type SkippedFile = { path: string; reason: SkipReason };

export type ReadFile = { file: DiffFile; digest: DigestFile };

type Piece = { path: string; text: string; changed: number };

export type Batch = { pieces: Piece[]; chars: number };

export type ReadingSummary = {
  digest: ChangeDigest;
  read: ReadFile[];
  skipped: SkippedFile[];
  changedLines: number;
  size: SizeGuess;
};

export type ReadingPlan = ReadingSummary & {
  /** At least one: batch 1 always exists, so it can carry the skipped list. */
  batches: [Batch, ...Batch[]];
};

/**
 * Digest, read/skip partition, and size guess without formatting patch batches.
 */
export function digestAndSize(files: readonly DiffFile[]): ReadingSummary {
  const digest = buildDigest(files);
  const digests = new Map(digest.files.map((item) => [item.path, item]));
  const read: ReadFile[] = [];
  const skipped: SkippedFile[] = [];
  for (const file of files) {
    const item = digests.get(file.path);
    const reason = skipReason(file, item);
    if (reason !== undefined) {
      skipped.push({ path: file.path, reason });
    } else if (item !== undefined) {
      read.push({ file, digest: item });
    }
  }
  const changedLines = read.reduce(
    (total, item) => total + item.digest.added + item.digest.removed,
    0,
  );
  return {
    digest,
    read,
    skipped,
    changedLines,
    size: guessSize(changedLines),
  };
}

/**
 * The files a reviewer reads, in digest order, packed into batches that fit one tool result.
 * Skips what reading cannot change: lockfiles, binaries, images, pure renames and copies, moved
 * blocks, generated output, and every file of a same-change cluster but the first.
 */
export function readingPlan(files: readonly DiffFile[], budget = BATCH_CHARS): ReadingPlan {
  const summary = digestAndSize(files);
  const preamble = formatSkipped(summary.skipped).join("\n").length;
  const [first = { pieces: [], chars: 0 }, ...rest] = packBatches(summary.read, budget, preamble);
  return {
    ...summary,
    batches: [first, ...rest],
  };
}

function skipReason(file: DiffFile, digest: DigestFile | undefined): SkipReason | undefined {
  if (isLockfilePath(file.path)) {
    return { kind: "lockfile" };
  }
  if (file.image) {
    return { kind: "image" };
  }
  if (file.binary || digest === undefined) {
    return { kind: "binary" };
  }
  if (digest.mirrorOf !== undefined) {
    return { kind: "mirror", of: digest.mirrorOf };
  }
  if ((digest.kind === "rename" || digest.kind === "copy") && digest.added + digest.removed === 0) {
    return { kind: digest.kind };
  }
  if (digest.kind === "move" || digest.kind === "generated") {
    return { kind: digest.kind };
  }
  return undefined;
}

/**
 * Greedy, in order. A file that fits the budget stays whole and opens a new batch when the
 * current one is full. A bigger file splits at hunk boundaries; one hunk bigger than the
 * budget fills a batch alone and prints whole.
 */
function packBatches(readFiles: readonly ReadFile[], budget: number, reserved: number): Batch[] {
  const batches: Batch[] = [];
  let current: Batch = { pieces: [], chars: reserved };
  const fits = (chars: number): boolean => current.chars + chars <= budget;
  const close = (): void => {
    if (current.pieces.length > 0) {
      batches.push(current);
      current = { pieces: [], chars: 0 };
    }
  };
  const add = (piece: Piece): void => {
    current.pieces.push(piece);
    current.chars += piece.text.length + 1;
  };
  for (const { file, digest } of readFiles) {
    const total = file.hunks.length;
    if (total < 2 || file.hunks.every((hunk) => hunk.lines.length === 0)) {
      const whole = numberedPatch(file, file.hunks);
      if (!fits(whole.length)) {
        close();
      }
      add({ path: file.path, text: whole, changed: digest.added + digest.removed });
      continue;
    }
    const width = lineNumberWidth(file.hunks);
    const formattedHunks = file.hunks.map((hunk) => numberedHunk(hunk, width));
    const prefixChars = [0];
    const prefixChanged = [0];
    for (let i = 0; i < total; i += 1) {
      const hunkDigest = digest.hunks[i];
      prefixChars.push((prefixChars[i] ?? 0) + (formattedHunks[i]?.length ?? 0));
      prefixChanged.push(
        (prefixChanged[i] ?? 0) +
          (hunkDigest === undefined ? 0 : hunkDigest.added + hunkDigest.removed),
      );
    }
    const wholeLength = file.headerPatch.length + (prefixChars[total] ?? 0) + total;
    if (wholeLength <= budget) {
      const whole = `${file.headerPatch}${formattedHunks.join("\n")}\n`;
      if (!fits(whole.length)) {
        close();
      }
      add({ path: file.path, text: whole, changed: prefixChanged[total] ?? 0 });
      continue;
    }
    const partHeader = (start: number, end: number): string =>
      `# ${file.path} · hunks ${start + 1}-${end} of ${total}\n`;
    const partLength = (start: number, end: number): number =>
      partHeader(start, end).length +
      file.headerPatch.length +
      ((prefixChars[end] ?? 0) - (prefixChars[start] ?? 0)) +
      (end - start);
    const partPiece = (start: number, end: number): Piece => ({
      path: file.path,
      text: `${partHeader(start, end)}${file.headerPatch}${formattedHunks.slice(start, end).join("\n")}\n`,
      changed: (prefixChanged[end] ?? 0) - (prefixChanged[start] ?? 0),
    });
    let start = 0;
    for (let end = 1; end <= total; end += 1) {
      if (fits(partLength(start, end))) {
        continue;
      }
      if (end - 1 > start) {
        add(partPiece(start, end - 1));
        start = end - 1;
      }
      close();
    }
    add(partPiece(start, total));
  }
  close();
  return batches;
}

/** Batch `n` (1-based) as `show --batch n` prints it. */
export function formatBatch(plan: ReadingPlan, n: number): string {
  const count = plan.batches.length;
  const batch = plan.batches[n - 1];
  if (!Number.isInteger(n) || batch === undefined) {
    throw new Error(
      `no batch ${n}: this range has ${count} batch${count === 1 ? "" : "es"} (${batchRange(count)})`,
    );
  }
  const files = new Set(batch.pieces.map((piece) => piece.path)).size;
  const changed = batch.pieces.reduce((total, piece) => total + piece.changed, 0);
  const lines = [
    `# Batch ${n} of ${count} · ${plural(files, "file")} · ${plural(changed, "changed line")}`,
  ];
  if (n === 1) {
    lines.push(...formatSkipped(plan.skipped));
  }
  for (const piece of batch.pieces) {
    lines.push(piece.text);
  }
  lines.push(n < count ? `# Next: show --batch ${n + 1}` : "# Last batch");
  return lines.join("\n");
}

function formatSkipped(skipped: readonly SkippedFile[]): string[] {
  if (skipped.length === 0) {
    return [];
  }
  const head = `# Skipped ${plural(skipped.length, "file")}; show --file <path> reads one`;
  if (skipped.length <= MAX_SKIPPED_LINES) {
    return [`${head}:`, ...skipped.map((item) => `#   ${item.path} · ${reasonLabel(item.reason)}`)];
  }
  const counts = new Map<string, number>();
  for (const item of skipped) {
    const label =
      item.reason.kind === "mirror" ? "same change as another file" : reasonLabel(item.reason);
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const tally = [...counts].map(([label, total]) => `${total} ${label}`).join(", ");
  return [`${head}. The digest names them: ${tally}`];
}

function reasonLabel(reason: SkipReason): string {
  switch (reason.kind) {
    case "mirror":
      return `same change as ${reason.of}`;
    case "rename":
    case "copy":
      return `${reason.kind} +0/-0`;
    case "move":
      return "moved lines only";
    default:
      return reason.kind;
  }
}

/** The digest line that says how to read the change. */
export function formatReadLine(plan: ReadingPlan): string {
  return [
    `read: ${batchRange(plan.batches.length)}`,
    `${plural(plan.changedLines, "changed line")} in ${plural(plan.read.length, "file")}`,
    `${plural(plan.skipped.length, "file")} skipped`,
  ].join(" · ");
}

function batchRange(count: number): string {
  return `show --batch ${count === 1 ? "1" : `1..${count}`}`;
}

export function formatSizeLine(plan: ReadingPlan): string {
  return `size guess: ${plan.size.size} · ${plan.size.reason}`;
}

export function plural(n: number, word: string): string {
  return `${n.toLocaleString("en-US")} ${word}${n === 1 ? "" : "s"}`;
}
