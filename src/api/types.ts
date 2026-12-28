import type { DiffBucketStat } from "../schema/hunk-meta.ts";
import type { Theme } from "../schema/theme.ts";
import type {
  Attention,
  DiffLine,
  FileStatus,
  HunkRef,
  Questions,
  Relocation,
  SkippedFile,
  SourceSide,
  StoredReviewDocument,
} from "../schema/types.ts";
import type { ThemeSource } from "./theme.ts";

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/** Single home for the git side union. SourceSide in schema is the same fact. */
export type FileSide = SourceSide;
export type FileKind = "text" | "image" | "lockfile";

/** Hunk group ids outside the review document. The UI fetches them with the same hunks endpoint. */
export const REVIEW_BUCKETS = {
  unassigned: "unassigned",
  lockfiles: "lockfiles",
} as const;

export type ReviewBucket = (typeof REVIEW_BUCKETS)[keyof typeof REVIEW_BUCKETS];

export type ApiHunk = HunkRef & {
  lines: DiffLine[];
};

export type ApiGroupFile = {
  path: string;
  oldPath?: string;
  kind: FileKind;
  status: FileStatus;
  patch: string;
  relocation?: Relocation;
  /** What changed in a file with no changed lines, such as "Added empty file" or "Mode 100644 → 100755". */
  bareChange?: string;
  added?: number;
  removed?: number;
  /** False when this group holds only some of the file's live hunks. Pierre cannot hydrate those against the full blobs. */
  complete: boolean;
  hunks: ApiHunk[];
};

export type ApiHunks = {
  files: ApiGroupFile[];
};

export type ApiCommit = {
  sha: string;
  shortSha: string;
  subject: string;
  body: string;
};

/** Consecutive lines last changed by the same commit. */
export type ApiBlameRun = {
  sha: string;
  author: string;
  timestamp: number;
  /** First line of the commit message. */
  summary: string;
  /** First line of the run, from 1. */
  lineNumber: number;
  /** How many lines the run has. */
  lines: number;
};

export type ApiTextChange = {
  before: string;
  after: string;
};

export type ApiTextChanges = {
  title?: ApiTextChange;
  summary?: ApiTextChange;
  why?: ApiTextChange;
};

export type ApiListChange = {
  added: string[];
  removed: string[];
};

/** Added, removed, or rewritten. Null on the side where the group had none. */
export type ApiAttentionChange =
  | { before: Attention | null; after: Attention }
  | { before: Attention; after: null };

/** Hunks, counted the way refresh tags them. */
export type ApiHunkCounts = {
  new: number;
  changed: number;
  reformat: number;
  gone: number;
};

export type ApiGroupChange = {
  id: string;
  state: "added" | "removed" | "kept";
  title: string;
  text: ApiTextChanges;
  attention?: ApiAttentionChange;
  questions: ApiListChange;
  /** Captions of the focus ranges. */
  focus: ApiListChange;
  /** Text of the line notes. */
  notes: ApiListChange;
  /** Each as Markdown: the path in code, then the note. */
  fileNotes: ApiListChange;
  files: ApiListChange;
  /** Missing when git no longer has the previous commits. */
  hunks?: ApiHunkCounts;
};

/** What the review says now that it did not say before. Interpretation only; live git stays the how. */
export type ApiChanges = {
  since: { baseSha?: string; headSha?: string };
  text: ApiTextChanges;
  lookFor: ApiListChange;
  /** Source labels. */
  sources: ApiListChange;
  /** Each as Markdown: the story name in bold, then its summary. */
  parts: ApiListChange;
  /** Groups that changed, in reading order; removed groups last. */
  groups: ApiGroupChange[];
  /** Missing when git no longer has the previous commits. */
  hunks?: ApiHunkCounts;
};

export type ApiFile = {
  path: string;
  ref: string;
  side: FileSide;
  content: string;
};

export type ApiBlame = {
  runs: ApiBlameRun[];
  content: string;
};

export type ApiReview = {
  /** The on-disk form, so it can be saved as a review.json again. */
  document: StoredReviewDocument;
  repo: {
    name: string;
    origin: string | null;
    /** Local work tree path. Null in an export: it names a folder on the machine that wrote it. */
    root: string | null;
  };
  resolved: {
    baseRef: string;
    headRef: string;
    /** The tip of `baseRef`, which can be ahead of the fork point. A diff starts at `mergeBaseSha`. */
    baseSha: string;
    headSha: string;
    mergeBaseSha: string;
  };
  coverage: {
    unassignedCount: number;
    staleCount: number;
  };
  groups: {
    id: string;
    title: string;
    why?: string;
    summary: string;
    attention?: Attention;
    questions: Questions;
    dependsOn: string[];
    part?: string;
    sources: string[];
    suggestedOrder: number;
    staleCount: number;
    added: number;
    removed: number;
    /** True when live git marks every file in the group as mechanical or a mirror cluster. */
    skippable: boolean;
    files: string[];
    /** Canonical hunk keys (`hunkKey`) owned by this group, grouped by head path. */
    fileHunks: Record<string, string[]>;
  }[];
  buckets: DiffBucketStat[];
  unassigned: { hunkCount: number; files: string[]; fileHunks: Record<string, string[]> };
  lockfiles: { fileCount: number; files: string[] };
  staleSources: { id: string; path: string; side: FileSide; line: number }[];
  files: {
    path: string;
    oldPath?: string;
    relocation?: Relocation;
    status: FileStatus;
  }[];
  skipped: SkippedFile[];
  commits: ApiCommit[];
  /** Set when the document names the review it was refreshed from. */
  changes?: ApiChanges;
  /** From `.comprehende/theme.json` in the repository, then in the home folder. No paths: an export is a public page. */
  themes: { source: ThemeSource; theme: Theme }[];
};
