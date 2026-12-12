import type { HunkRef, PrCommentSource, ReviewSource } from "./review.ts";

export type {
  Attention,
  AttentionKind,
  FocusRange,
  GroupSchemaKey,
  LineNote,
  LinkedSource,
  HunkRef,
  PrCommentSource,
  Questions,
  ReviewDocument,
  ReviewGroup,
  ReviewHunkRef,
  ReviewPart,
  ReviewSource,
  Source,
  StoredReviewDocument,
  TranscriptSource,
} from "./review.ts";

export const REVIEW_SIZES = ["trivial", "small", "medium", "large", "very-large"] as const;

export type ReviewSize = (typeof REVIEW_SIZES)[number];

export function isReviewSize(value: unknown): value is ReviewSize {
  return typeof value === "string" && (REVIEW_SIZES as readonly string[]).includes(value);
}

export function padIndex(index: number): string {
  return String(index).padStart(2, "0");
}

export function sizeLabel(size: ReviewSize): string {
  return size.replace("-", " ");
}

export function shortSha(sha: string): string {
  return sha.slice(0, 7);
}

/** Last slash segment of a git path. Git paths use forward slashes. */
export function basename(path: string): string {
  const slash = path.lastIndexOf("/");
  return slash === -1 ? path : path.slice(slash + 1);
}

export const ATTENTION_KINDS = ["contract", "tradeoff", "product", "risk"] as const;

export const FOCUS_MAX_LINES = 25;
export const NOTES_MAX = 3;
export const QUESTIONS_MAX = 2;

export const GROUP_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const WINDOWS_RESERVED_GROUP_ID_PATTERN = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/;

export function isSafeGroupId(value: string): boolean {
  return GROUP_ID_PATTERN.test(value) && !WINDOWS_RESERVED_GROUP_ID_PATTERN.test(value);
}

export const SOURCE_KINDS = ["ticket", "pr", "pr-comment", "commit", "transcript"] as const;

export type SourceKind = (typeof SOURCE_KINDS)[number];

export function isSourceKind(value: unknown): value is SourceKind {
  return typeof value === "string" && (SOURCE_KINDS as readonly string[]).includes(value);
}

export type SourceSide = "old" | "new";

export function isSourceSide(value: unknown): value is SourceSide {
  return value === "old" || value === "new";
}

export type LinePinnedSource = PrCommentSource & {
  path: string;
  side: SourceSide;
  line: number;
};

export type HunkIndex = {
  source: ReviewSource;
  hunks: HunkRef[];
  skipped: SkippedFile[];
};

export type SkippedFile = {
  path: string;
  reason: "binary" | "lockfile";
};

export type DiffLineKind = "ctx" | "add" | "del";

export type DiffLine = {
  kind: DiffLineKind;
  oldNumber: number | null;
  newNumber: number | null;
  text: string;
  /** Other side of a block git would mark with `--color-moved`. */
  moved?: { path: string; line: number };
};

/** Git rename or copy. `similarity` is the similarity index, 0–100. */
export type Relocation = {
  kind: "rename" | "copy";
  similarity?: number;
};

export type LiveHunk = HunkRef & {
  header: string;
  lines: DiffLine[];
  patch: string;
};

export type FileStatus = "added" | "deleted" | "modified" | "renamed";

export type DiffFile = {
  path: string;
  oldPath?: string;
  status: FileStatus;
  binary: boolean;
  image: boolean;
  headerPatch: string;
  patch: string;
  hunks: LiveHunk[];
  /** Present when git printed `rename from`/`to` or `copy from`/`to`. */
  relocation?: Relocation;
  /** Present on lockfile stubs that never loaded patch text. */
  added?: number;
  removed?: number;
  /** The head blob carries a generated marker in its first lines or `linguist-generated` in `.gitattributes`. Set by readDiff. */
  generated?: boolean;
};
