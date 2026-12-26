import { isLockfilePath } from "../schema/lockfile.ts";
import type { DiffFile } from "../schema/types.ts";
import { buildDigest, formatDigest, type ChangeDigest, type DigestFile } from "./digest.ts";
import { guessSize, type SizeGuess } from "./draft.ts";
import { formatFacts } from "./facts.ts";
import {
  lineNumberWidth,
  numberedHunkLines,
  numberedPatch,
  numberingMode,
  type NumberedHunkLines,
  type NumberedLine,
} from "./show.ts";

/** Room under the smallest agent tool-result cap (Claude Code cuts Bash output at 30,000 chars). */
export const BATCH_CHARS = 27_000;

/** Max characters added by `formatBatch`'s header, footer, and joining newlines. */
const BATCH_CHROME_CHARS = 100;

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

export const plural = (count: number, word: string) =>
  `${count.toLocaleString("en-US")} ${word}${count === 1 ? "" : "s"}`;

function skipReasonForFile(file: DiffFile, digest: DigestFile | undefined): SkipReason | undefined {
  if (isLockfilePath(file.path)) return { kind: "lockfile" };
  if (file.image) return { kind: "image" };
  if (file.binary || !digest) return { kind: "binary" };
  if (digest.mirrorOf) return { kind: "mirror", of: digest.mirrorOf };
  if (
    digest.kind === "rename" ||
    digest.kind === "copy" ||
    digest.kind === "move" ||
    digest.kind === "generated"
  ) {
    return { kind: digest.kind };
  }
  return undefined;
}

/** Digest, read/skip partition, and size guess without formatting patch batches. */
export function digestAndSize(files: readonly DiffFile[]): ReadingSummary {
  const digest = buildDigest(files);
  const digests = new Map(digest.files.map((item) => [item.path, item]));
  const read: ReadFile[] = [];
  const skipped: SkippedFile[] = [];

  for (const file of files) {
    const fileDigest = digests.get(file.path);
    const reason = skipReasonForFile(file, fileDigest);
    if (reason) skipped.push({ path: file.path, reason });
    else if (fileDigest) read.push({ file, digest: fileDigest });
  }

  const changedLines = read.reduce((sum, item) => sum + item.digest.added + item.digest.removed, 0);
  return { digest, read, skipped, changedLines, size: guessSize(changedLines) };
}

function skipReasonLabel(reason: SkipReason): string {
  if (reason.kind === "mirror") return `same change as ${reason.of}`;
  if (reason.kind === "rename" || reason.kind === "copy") return `${reason.kind} +0/-0`;
  if (reason.kind === "move") return "moved lines only";
  return reason.kind;
}

function formatSkipped(skipped: readonly SkippedFile[]): string[] {
  if (skipped.length === 0) return [];

  const head = `# Skipped ${plural(skipped.length, "file")}; show --file <path> reads one`;
  if (skipped.length <= MAX_SKIPPED_LINES) {
    return [
      `${head}:`,
      ...skipped.map((item) => `#   ${item.path} · ${skipReasonLabel(item.reason)}`),
    ];
  }

  const counts = new Map<string, number>();
  for (const item of skipped) {
    const label =
      item.reason.kind === "mirror" ? "same change as another file" : skipReasonLabel(item.reason);
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const summary = [...counts].map(([label, count]) => `${count} ${label}`).join(", ");
  return [`${head}. The digest names them: ${summary}`];
}

function sliceNumberedLines(
  lines: readonly NumberedLine[],
  overhead: number,
  firstCap: number,
  nextCap: number,
): { start: number; end: number }[] {
  const slices: { start: number; end: number }[] = [];

  for (let start = 0; start < lines.length;) {
    const cap = slices.length === 0 ? firstCap : nextCap;
    let bodyChars = 0;
    let end = start;

    while (end < lines.length) {
      const line = lines[end];
      if (!line) break;
      const cost = line.text.length + 1;
      if (end > start && overhead + bodyChars + cost > cap) break;
      bodyChars += cost;
      end++;
      if (overhead + bodyChars > cap) {
        // Single line exceeds the cap: emit it alone to guarantee progress.
        break;
      }
    }

    slices.push({ start, end });
    start = end;
  }

  return slices;
}

function formatPartHeader(
  path: string,
  hunkIndex: number,
  totalHunks: number,
  part: number,
  totalParts: number,
): string {
  return `# ${path} · hunk ${hunkIndex + 1} of ${totalHunks} (part ${part}/${totalParts})\n`;
}

/**
 * The files a reviewer reads, in digest order, packed into batches that fit one tool result.
 * Skips what reading cannot change: lockfiles, binaries, images, pure renames and copies, moved
 * blocks, generated output, and every file of a same-change cluster but the first.
 *
 * Greedy, in order. A file that fits the budget stays whole and opens a new batch when the
 * current one is full. A bigger file splits at hunk boundaries; a single hunk that exceeds the
 * budget splits across consecutive batches at line boundaries.
 */
export function readingPlan(files: readonly DiffFile[], budget = BATCH_CHARS): ReadingPlan {
  const summary = digestAndSize(files);
  const skippedLines = formatSkipped(summary.skipped);
  const preamble = skippedLines.length > 0 ? skippedLines.join("\n").length + 1 : 0;
  const chrome = Math.min(BATCH_CHROME_CHARS, Math.floor(budget / 4));
  const freshCap = Math.max(1, budget - chrome - 1);

  const batches: Batch[] = [];
  let current: Batch = { pieces: [], chars: chrome + preamble };

  const fits = (chars: number) => current.chars + chars + 1 <= budget;

  const closeBatch = () => {
    if (current.pieces.length === 0) return;
    batches.push(current);
    current = { pieces: [], chars: chrome };
  };

  const addPiece = (piece: Piece) => {
    current.pieces.push(piece);
    current.chars += piece.text.length + 1;
  };

  const packOversizedHunk = (
    file: DiffFile,
    hunk: NumberedHunkLines,
    hunkIndex: number,
    totalHunks: number,
  ) => {
    const maxParts = Math.max(1, hunk.lines.length);
    const overhead =
      formatPartHeader(file.path, hunkIndex, totalHunks, maxParts, maxParts).length +
      file.headerPatch.length +
      hunk.header.length +
      1;
    const currentCap = budget - current.chars - 1;

    let slices: { start: number; end: number }[];
    if (current.pieces.length > 0) {
      const inFresh = sliceNumberedLines(hunk.lines, overhead, freshCap, freshCap);
      const firstLineCost = (hunk.lines[0]?.text.length ?? 0) + 1;
      const inCurrent =
        overhead + firstLineCost <= currentCap
          ? sliceNumberedLines(hunk.lines, overhead, currentCap, freshCap)
          : undefined;

      if (inCurrent && inCurrent.length < 1 + inFresh.length) {
        slices = inCurrent;
      } else {
        closeBatch();
        slices = inFresh;
      }
    } else {
      slices = sliceNumberedLines(hunk.lines, overhead, currentCap, freshCap);
    }

    slices.forEach((slice, partIndex) => {
      if (partIndex > 0) closeBatch();
      const lines = hunk.lines.slice(slice.start, slice.end);
      const header = formatPartHeader(
        file.path,
        hunkIndex,
        totalHunks,
        partIndex + 1,
        slices.length,
      );
      addPiece({
        path: file.path,
        text: `${header}${file.headerPatch}${hunk.header}\n${lines.map((line) => line.text).join("\n")}\n`,
        changed: lines.filter((line) => line.changed).length,
      });
    });
  };

  for (const { file, digest } of summary.read) {
    const total = file.hunks.length;
    if (total === 0 || file.hunks.every((hunk) => hunk.lines.length === 0)) {
      const whole = numberedPatch(file, file.hunks);
      if (!fits(whole.length)) closeBatch();
      addPiece({ path: file.path, text: whole, changed: digest.added + digest.removed });
      continue;
    }

    const width = lineNumberWidth(file.hunks);
    const mode = numberingMode(file.status);
    const numbered = file.hunks.map((hunk) => numberedHunkLines(hunk, width, mode));
    const formatted = numbered.map(({ header, lines }) =>
      lines.length > 0 ? `${header}\n${lines.map((line) => line.text).join("\n")}` : header,
    );

    const prefixChars = [0];
    const prefixChanged = [0];
    for (let i = 0; i < total; i++) {
      const previousChars = prefixChars[i] ?? 0;
      const previousChanged = prefixChanged[i] ?? 0;
      const hunkText = formatted[i] ?? "";
      const digestHunk = digest.hunks[i];
      prefixChars.push(previousChars + hunkText.length);
      prefixChanged.push(
        previousChanged + (digestHunk ? digestHunk.added + digestHunk.removed : 0),
      );
    }

    const totalChars = prefixChars[total] ?? 0;
    const totalChanged = prefixChanged[total] ?? 0;
    const wholeLength = file.headerPatch.length + totalChars + total;
    if (fits(wholeLength) || (current.pieces.length > 0 && wholeLength <= freshCap)) {
      const whole = `${file.headerPatch}${formatted.join("\n")}\n`;
      if (!fits(whole.length)) closeBatch();
      addPiece({ path: file.path, text: whole, changed: totalChanged });
      continue;
    }

    const rangeHeader = (start: number, end: number) =>
      `# ${file.path} · hunks ${start + 1}-${end} of ${total}\n`;

    const rangeLength = (start: number, end: number) =>
      rangeHeader(start, end).length +
      file.headerPatch.length +
      ((prefixChars[end] ?? 0) - (prefixChars[start] ?? 0)) +
      (end - start);

    const buildRangePiece = (start: number, end: number): Piece => ({
      path: file.path,
      text: `${rangeHeader(start, end)}${file.headerPatch}${formatted.slice(start, end).join("\n")}\n`,
      changed: (prefixChanged[end] ?? 0) - (prefixChanged[start] ?? 0),
    });

    let start = 0;
    for (let i = 0; i < total; i++) {
      const singleLength = rangeLength(i, i + 1);
      const hunkLines = numbered[i];
      if (!hunkLines) continue;

      const exceedsFresh = singleLength > freshCap;
      const exceedsEmptyCurrent = start === i && current.pieces.length === 0 && !fits(singleLength);
      if (hunkLines.lines.length > 0 && (exceedsFresh || exceedsEmptyCurrent)) {
        if (i > start) addPiece(buildRangePiece(start, i));
        packOversizedHunk(file, hunkLines, i, total);
        start = i + 1;
        continue;
      }

      if (fits(rangeLength(start, i + 1))) continue;

      if (i > start) {
        addPiece(buildRangePiece(start, i));
        start = i;
      }
      closeBatch();

      if (!fits(rangeLength(start, i + 1)) && hunkLines.lines.length > 0) {
        packOversizedHunk(file, hunkLines, i, total);
        start = i + 1;
      }
    }

    if (start < total) addPiece(buildRangePiece(start, total));
  }

  closeBatch();
  const [first = { pieces: [], chars: 0 }, ...rest] = batches;
  return { ...summary, batches: [first, ...rest] };
}

const batchRange = (count: number) => `show --batch ${count === 1 ? "1" : `1..${count}`}`;

/** Batch `n` (1-based) as `show --batch n` prints it. */
export function formatBatch(plan: ReadingPlan, batchNumber: number): string {
  const count = plan.batches.length;
  const batch = plan.batches[batchNumber - 1];
  if (!Number.isInteger(batchNumber) || !batch) {
    throw new Error(
      `no batch ${batchNumber}: this range has ${count} batch${count === 1 ? "" : "es"} (${batchRange(count)})`,
    );
  }

  const fileCount = new Set(batch.pieces.map((piece) => piece.path)).size;
  const changedCount = batch.pieces.reduce((sum, piece) => sum + piece.changed, 0);
  return [
    `# Batch ${batchNumber} of ${count} · ${plural(fileCount, "file")} · ${plural(changedCount, "changed line")}`,
    ...(batchNumber === 1 ? formatSkipped(plan.skipped) : []),
    ...batch.pieces.map((piece) => piece.text),
    batchNumber < count ? `# Next: show --batch ${batchNumber + 1}` : "# Last batch",
  ].join("\n");
}

/** The digest line that says how to read the change. */
export const formatReadLine = (plan: ReadingPlan, options?: { inline?: boolean }) =>
  [
    `read: ${options?.inline ? "inline" : batchRange(plan.batches.length)}`,
    `${plural(plan.changedLines, "changed line")} in ${plural(plan.read.length, "file")}`,
    `${plural(plan.skipped.length, "file")} skipped`,
  ].join(" · ");

export const formatSizeLine = (plan: ReadingPlan) =>
  `size guess: ${plan.size.size} · ${plan.size.reason}`;

export type FormatPregroupDigestOptions = {
  budget?: number;
  facts?: readonly string[];
  batchFiles?: readonly string[];
};

export type PregroupDigestResult = {
  inline: boolean;
  text: string;
};

/**
 * Builds the `pregroup --digest` output and reports whether batch 1 was inlined.
 * When the change fits in one batch and the combined digest, optional facts, and batch 1
 * stay within `budget`, emits `read: inline` and appends batch 1 directly below.
 * Otherwise prints `# Batch files` ahead of `# Facts` so output truncation cannot hide paths.
 */
export function buildPregroupDigest(
  plan: ReadingPlan,
  range: string,
  options: FormatPregroupDigestOptions = {},
): PregroupDigestResult {
  const budget = options.budget ?? BATCH_CHARS;
  const factsText = options.facts && options.facts.length > 0 ? formatFacts(options.facts) : "";

  if (plan.batches.length === 1) {
    const inlineDigest = formatDigest(plan.digest, range, [
      formatReadLine(plan, { inline: true }),
      formatSizeLine(plan),
    ]);
    const combined = [inlineDigest, ...(factsText ? [factsText] : []), formatBatch(plan, 1)].join(
      "\n\n",
    );
    if (combined.length <= budget) {
      return { inline: true, text: combined };
    }
  }

  const digestText = formatDigest(plan.digest, range, [formatReadLine(plan), formatSizeLine(plan)]);
  const batchFilesText =
    options.batchFiles && options.batchFiles.length > 0
      ? ["# Batch files", ...options.batchFiles.map((file) => `- ${file}`)].join("\n")
      : "";
  const text = [
    digestText,
    ...(batchFilesText ? [batchFilesText] : []),
    ...(factsText ? [factsText] : []),
  ].join("\n\n");
  return { inline: false, text };
}
