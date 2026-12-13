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
export function bucketShowsFileCount(entry: DiffBucketStat): boolean {
  return entry.bucket === "mechanical" || (entry.added === 0 && entry.removed === 0);
}
