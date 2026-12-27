import type { DiffLineKind } from "./types.ts";

export type DiffBucketKind = "code" | "tests" | "docs" | "mechanical";

export type DiffBucketStat = {
  bucket: DiffBucketKind;
  files: number;
  added: number;
  removed: number;
};

export const DIFF_BUCKET_ORDER: readonly DiffBucketKind[] = ["code", "tests", "docs", "mechanical"];

export const DIFF_BUCKET_LABELS: Record<DiffBucketKind, string> = {
  code: "Code",
  tests: "Tests",
  docs: "Docs",
  mechanical: "Mechanical",
};

/** True when a bucket should display a file count instead of added/removed line counts. */
export const bucketShowsFileCount = (stat: DiffBucketStat) =>
  stat.bucket === "mechanical" || (stat.added === 0 && stat.removed === 0);

const SYMBOL_DECLARATION_RE =
  /^(?:export\s+(?:default\s+)?)?(?:async\s+)?(?:function|class|type|interface|enum)\s+([A-Za-z_]\w*)/;

export function addedSymbols(lines: string[]): string[] {
  const symbols = new Set<string>();
  for (const line of lines) {
    const name = SYMBOL_DECLARATION_RE.exec(line.trim())?.[1];
    if (name !== undefined) symbols.add(name);
  }
  return [...symbols];
}

export function lineDelta(lines: { kind: DiffLineKind }[]) {
  let added = 0;
  let removed = 0;
  for (const line of lines) {
    if (line.kind === "add") added++;
    else if (line.kind === "del") removed++;
  }
  return { added, removed };
}

type BlameRunLine = {
  sha: string;
  author: string;
  timestamp: number;
  summary: string;
  line: number;
};

type BlameRun = Omit<BlameRunLine, "line"> & { lineNumber: number; lines: number };

export function groupBlameRuns(lines: readonly BlameRunLine[]): BlameRun[] {
  const runs: BlameRun[] = [];
  for (const { line, ...rest } of lines) {
    const last = runs.at(-1);
    if (last && last.sha === rest.sha && last.author === rest.author) {
      last.lines += 1;
    } else {
      runs.push({ ...rest, lineNumber: line, lines: 1 });
    }
  }
  return runs;
}
