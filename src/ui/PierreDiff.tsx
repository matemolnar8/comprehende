import {
  EXTENSION_TO_FILE_FORMAT,
  hydratePartialDiff,
  parseDiffFromFile,
  parsePatchFiles,
  registerCustomTheme,
  resolveTheme,
  type DiffLineAnnotation,
  type FileDiffMetadata,
  type LineAnnotation,
  type SelectedLineRange,
} from "@pierre/diffs";
import { File, FileDiff, WorkerPoolContextProvider } from "@pierre/diffs/react";
import DiffsWorker from "@pierre/diffs/worker/worker.js?worker";
import { GripVerticalIcon } from "lucide-react";
import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { fenceLanguage } from "../api/markdown.ts";
import { fetchFile, shortSha } from "./api.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip.tsx";
import type { LetteredNote } from "@/lib/focus.ts";
import { EXPANSION_LINE_COUNT, GAP_CSS, GAP_SEPARATOR } from "@/lib/gap-style.ts";
import { canHydrateDiff, loadDiffFilesWith, splitHasTwoSides } from "@/lib/load-diff-files.ts";
import { patchSpans, type CodeBlockPins } from "@/lib/markdown-diff.ts";
import {
  gapSeparator,
  isPlainDownClick,
  reviewScroller,
  watchGapPin,
  type GapPin,
} from "@/lib/pin-gap-expand.ts";
import { movedMarkLabel, type MovedLabel, type MovedMark } from "@/lib/relocation.ts";
import {
  anchorLineInHunks,
  lineCommentsOn,
  lineTargetFromRange,
  selectedRange,
  useReviewComments,
  type LineComment,
  type LineTarget,
} from "@/lib/review-comments.ts";
import { commentsByLine, type FileComment } from "@/lib/source-display.ts";
import { DIFF_THEMES, recolorTheme, SYNTAX_RECOLORS, useTheme } from "@/lib/theme.ts";
import { cn } from "@/lib/utils.ts";
import { MovedChip } from "./components/MovedChip.tsx";
import { CommentPin, NotePin } from "./components/NotePin.tsx";
import { CommentThread } from "./components/YourComments.tsx";

for (const mode of ["light", "dark"] as const) {
  const recolor = SYNTAX_RECOLORS[mode];
  registerCustomTheme(DIFF_THEMES[mode], async () =>
    recolorTheme(await resolveTheme(recolor.base), DIFF_THEMES[mode], recolor),
  );
}

/** GitHub Primer diffblob colors, mapped into Pierre's shadow tree. */
const PIERRE_UNSAFE_CSS = `
[data-diffs-header],
[data-diff],
[data-file],
[data-error-wrapper],
[data-virtualizer-buffer] {
  --diffs-header-font-family: var(--font-sans) !important;
  --diffs-font-family: var(--font-mono) !important;
  --diffs-font-size: var(--diff-font-size) !important;
  --diffs-line-height: var(--diff-line-height) !important;
  --diffs-bg: var(--diff-canvas) !important;
  --diffs-light-bg: var(--diff-canvas) !important;
  --diffs-dark-bg: var(--diff-canvas) !important;
  --diffs-token-light-bg: transparent;
  --diffs-token-dark-bg: transparent;
  --diffs-bg-context-override: var(--diff-canvas);
  --diffs-bg-hover-override: var(--diff-hover);
  --diffs-bg-separator-override: var(--diff-hunk);
  --diffs-bg-buffer-override: var(--diff-hunk);
  --diffs-bg-addition-override: var(--diff-add-line);
  --diffs-bg-addition-number-override: var(--diff-add-num);
  --diffs-bg-addition-hover-override: var(--diff-add-line);
  --diffs-bg-addition-emphasis-override: var(--diff-add-word);
  --diffs-bg-deletion-override: var(--diff-del-line);
  --diffs-bg-deletion-number-override: var(--diff-del-num);
  --diffs-bg-deletion-hover-override: var(--diff-del-line);
  --diffs-bg-deletion-emphasis-override: var(--diff-del-word);
  background-color: var(--diff-canvas) !important;
  color: var(--diff-fg) !important;
}

[data-line-type="change-addition"] {
  background-color: var(--diff-add-line) !important;
}
[data-line-type="change-addition"][data-column-number] {
  background-color: var(--diff-add-num) !important;
}
[data-line-type="change-deletion"] {
  background-color: var(--diff-del-line) !important;
}
[data-line-type="change-deletion"][data-column-number] {
  background-color: var(--diff-del-num) !important;
}

/* Pins sit on the canvas; the gutter beside them must not read as a grey slab. */
[data-gutter-buffer="annotation"],
[data-line-annotation] {
  background-color: var(--diff-canvas) !important;
}

[data-overflow="scroll"] [data-code] {
  mask-image: linear-gradient(to right, black calc(100% - 1.5rem), transparent);
}
[data-overflow="scroll"] [data-line] {
  padding-inline-end: calc(1ch + 1.5rem) !important;
}

[data-diff-type="split"][data-overflow="scroll"] {
  grid-template-columns: minmax(0, var(--comprehende-split-left, 1fr)) minmax(0, var(--comprehende-split-right, 1fr)) !important;
}

@media (max-width: 799px) {
  [data-column-number] {
    padding-left: 1ch !important;
  }
  [data-line],
  [data-column-number],
  [data-no-newline] {
    padding-inline: 0.5ch !important;
  }
  [data-gutter-buffer] {
    padding-left: 1ch !important;
    padding-right: 0.5ch !important;
  }
}

[data-diff-type="split"][data-overflow="wrap"],
[data-dehydrated][data-diff-type="split"][data-overflow="scroll"] {
  grid-template-columns:
    var(--diffs-grid-number-column-width)
    minmax(0, var(--comprehende-split-left, 1fr))
    var(--diffs-grid-number-column-width)
    minmax(0, var(--comprehende-split-right, 1fr)) !important;
}
`;

/**
 * A blame stamp spans the code column only. Its gutter cell gets the same fill and top line and no
 * gap seam, so each stamp row is one band from the card edge, like the stamp over the file.
 */
const BLAME_CSS = `
[data-gutter-buffer="annotation"] {
  background-color: color-mix(in srgb, var(--muted) 50%, var(--diff-canvas)) !important;
  border-right: 0 !important;
  box-shadow: inset 0 1px 0 var(--border);
}
`;

/** A new file keeps the green gutter numbers but drops the green line wash across the whole file. */
const ADDED_FILE_CSS = `
[data-line-type="change-addition"] {
  background-color: var(--diff-canvas) !important;
}
[data-line-type="change-addition"][data-column-number] {
  background-color: var(--diff-canvas) !important;
  color: var(--add) !important;
}
`;

/** Single-side Markdown code blocks inherit their tone from the outer Cell, while keeping Pierre's selection highlight intact. */
const SNIPPET_PLAIN_CSS = `
[data-diff] {
  --diffs-bg-addition-override: transparent;
  --diffs-bg-addition-number-override: transparent;
  --diffs-bg-addition-hover-override: var(--diff-hover);
  --diffs-bg-deletion-override: transparent;
  --diffs-bg-deletion-number-override: transparent;
  --diffs-bg-deletion-hover-override: var(--diff-hover);
}
[data-line-type="change-addition"]:not([data-selected-line]),
[data-line-type="change-deletion"]:not([data-selected-line]),
[data-line-type="change-addition"][data-column-number]:not([data-selected-line]),
[data-line-type="change-deletion"][data-column-number]:not([data-selected-line]) {
  background-color: transparent !important;
}
`;

/** Unchanged or moved single-side code blocks keep neutral gutter numbers instead of green/red. */
const SNIPPET_NEUTRAL_NUMBERS_CSS = `
[data-line-type="change-addition"][data-column-number]:not([data-selected-line]),
[data-line-type="change-deletion"][data-column-number]:not([data-selected-line]) {
  color: var(--diffs-fg-number) !important;
}
`;

const BASE_OPTIONS = { theme: DIFF_THEMES, disableFileHeader: true, stickyHeader: false } as const;
const SNIPPET_OPTIONS = {
  ...BASE_OPTIONS,
  disableLineNumbers: true,
  unsafeCSS: PIERRE_UNSAFE_CSS,
} as const;

// A fixed locale and zone, so a stamp reads the same on every machine.
const STAMP_DATE = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export type Snippet = { lang: string | null; value: string; startLine?: number };
export type SnippetCommentContext = {
  pins: CodeBlockPins["inside"];
  draft: LineTarget | null;
  draftBody?: string;
  onDraftBodyChange?: (body: string) => void;
  spans: { old?: { start: number; end: number }; new?: { start: number; end: number } };
  onComment: (range: SelectedLineRange) => void;
  onDone: () => void;
  focusCommentId?: string;
};
export type FileAnnotation = {
  lineNumber: number;
  metadata: {
    sha: string;
    author: string;
    timestamp: number;
    summary: string;
    lines: number;
    /** First line of the run this stamp heads. */
    start: number;
    /** The commit is one of the commits under review. */
    inRange: boolean;
  };
};

/** The user's comments that end on one line, and the draft that ends there. */
type YourLineThread = {
  target: LineTarget;
  comments: LineComment[];
  composing: boolean;
  draftBody?: string;
  onDraftBodyChange?: (body: string) => void;
  onDone: () => void;
  showLine?: boolean;
};
type RowMeta = {
  comments?: FileComment[];
  focusId?: string;
  movedLabel?: MovedLabel;
  notes?: LetteredNote[];
  yours?: YourLineThread;
};

type Placed<T> = { item: T; side: "old" | "new"; line: number };

function buildRowAnnotations(opts: {
  notes?: readonly Placed<LetteredNote>[];
  comments?: readonly Placed<FileComment>[];
  yours?: readonly Placed<LineComment>[];
  draft?: {
    target: LineTarget;
    side: "old" | "new";
    line: number;
    body?: string;
    onBodyChange?: (body: string) => void;
  } | null;
  moves?: readonly { side: "old" | "new"; anchor: number; label: MovedLabel }[];
  focusCommentId?: string;
  onDone: () => void;
}): DiffLineAnnotation<RowMeta>[] | undefined {
  const byKey = new Map<string, DiffLineAnnotation<RowMeta>>();
  const slot = (side: "old" | "new", lineNumber: number) => {
    const key = `${side}:${lineNumber}`;
    let entry = byKey.get(key);
    if (entry === undefined) {
      entry = { side: side === "old" ? "deletions" : "additions", lineNumber, metadata: {} };
      byKey.set(key, entry);
    }
    return entry.metadata;
  };
  for (const placed of opts.notes ?? []) {
    const meta = slot(placed.side, placed.line);
    meta.notes ??= [];
    meta.notes.push(placed.item);
  }
  for (const placed of opts.comments ?? []) {
    const meta = slot(placed.side, placed.line);
    meta.comments ??= [];
    meta.comments.push(placed.item);
    meta.focusId = opts.focusCommentId;
  }
  for (const placed of opts.yours ?? []) {
    const meta = slot(placed.side, placed.line);
    const remapped =
      placed.item.target.side !== placed.side || placed.item.target.end !== placed.line;
    meta.yours ??= {
      target: placed.item.target,
      comments: [],
      composing: false,
      onDone: opts.onDone,
      showLine: remapped,
    };
    if (remapped) meta.yours.showLine = true;
    meta.yours.comments.push(placed.item);
  }
  if (opts.draft != null) {
    const meta = slot(opts.draft.side, opts.draft.line);
    meta.yours = {
      target: opts.draft.target,
      comments: meta.yours?.comments ?? [],
      composing: true,
      draftBody: opts.draft.body,
      onDraftBodyChange: opts.draft.onBodyChange,
      onDone: opts.onDone,
      showLine: meta.yours?.showLine,
    };
  }
  for (const move of opts.moves ?? []) {
    slot(move.side, move.anchor).movedLabel = move.label;
  }
  return byKey.size === 0 ? undefined : [...byKey.values()];
}

export const clampSplitRatio = (ratio: number) => Math.min(0.8, Math.max(0.2, ratio));

/**
 * A line whose commit is in the reviewed range gets a primary gutter bar: "touched in this review", not "added".
 * The bar starts on the gutter cell of the run's stamp, so it is one line down the card edge.
 */
export function blameGutterCss(runs: readonly FileAnnotation["metadata"][]): string {
  const inRange = runs.filter((run) => run.inRange);
  const cells = inRange.flatMap((run) =>
    Array.from(
      { length: run.lines },
      (_, offset) => `[data-column-number="${run.start + offset}"]`,
    ),
  );
  if (cells.length === 0) return "";
  const stamps = inRange
    .filter((run) => run.start > 1)
    .map((run) => `[data-column-number="${run.start - 1}"] + [data-gutter-buffer="annotation"]`);
  const lineRule = `:is(${cells.join(",")}) {\n  box-shadow: inset 2px 0 0 var(--primary);\n}`;
  return stamps.length === 0
    ? lineRule
    : `${lineRule}\n:is(${stamps.join(",")}) {\n  box-shadow: inset 2px 0 0 var(--primary), inset 0 1px 0 var(--border);\n}`;
}

export function PierreDiffPool({ children }: { children: ReactNode }) {
  const poolOptions = useMemo(() => {
    const cores =
      typeof navigator === "undefined" ? 4 : Math.max(1, navigator.hardwareConcurrency || 4);
    return {
      workerFactory: () => new DiffsWorker(),
      poolSize: Math.max(2, Math.min(6, Math.floor(cores / 2))),
    };
  }, []);
  const highlighterOptions = useMemo(
    () => ({
      theme: DIFF_THEMES,
      tokenizeMaxLineLength: 1000,
      useTokenTransformer: true,
      lineDiffType: "none" as const,
    }),
    [],
  );
  return (
    <WorkerPoolContextProvider poolOptions={poolOptions} highlighterOptions={highlighterOptions}>
      {children}
    </WorkerPoolContextProvider>
  );
}

function patchKey(patch: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < patch.length; i++) hash = Math.imul(hash ^ patch.charCodeAt(i), 0x01000193);
  return `${patch.length.toString(16)}:${(hash >>> 0).toString(16)}`;
}

const loadDiffFiles = (fileDiff: FileDiffMetadata) => loadDiffFilesWith(fileDiff, fetchFile);

function renderRowAnnotation({
  metadata: { comments, focusId, movedLabel, notes, yours },
}: DiffLineAnnotation<RowMeta>): ReactNode {
  // The moved chip comes last: it hangs on the line before its block, so it sits just above it.
  return (
    <>
      {notes?.length ? <NotePin notes={notes} /> : null}
      {comments?.length ? <CommentPin comments={comments} focusId={focusId} /> : null}
      {yours !== undefined ? <CommentThread {...yours} className="py-1" /> : null}
      {movedLabel !== undefined ? <MovedChip label={movedLabel} /> : null}
    </>
  );
}

const renderBlameAnnotation = (annotation: LineAnnotation<FileAnnotation["metadata"]>) => (
  <BlameStamp meta={annotation.metadata} />
);

export const InReviewBadge = () => (
  <Badge variant="ref" size="sm" className="h-4 shrink-0 px-1">
    In this review
  </Badge>
);

/** Heads one blame run: the commit that last changed the lines below it. */
export function BlameStamp({
  meta,
  indent,
}: {
  meta: FileAnnotation["metadata"];
  /** Set on the stamp over the file, which sits outside Pierre's code column. */
  indent?: number;
}) {
  const day = STAMP_DATE.format(new Date(meta.timestamp * 1000));
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div
          style={{ paddingLeft: indent === undefined ? undefined : indent + 12 }}
          className={cn(
            "grid h-[var(--diff-line-height)] min-w-0 cursor-default [grid-template-columns:3.75rem_6rem_minmax(0,1fr)_minmax(0,auto)_auto] items-center gap-2 bg-[color-mix(in_srgb,var(--muted)_50%,var(--diff-canvas))] px-3 font-sans text-xs leading-none text-muted-foreground",
            indent === undefined
              ? "border-t border-border"
              : meta.inRange && "shadow-[inset_2px_0_0_var(--primary)]",
          )}
        >
          <code className="font-mono text-foreground">{shortSha(meta.sha)}</code>
          <span className="flex">{meta.inRange ? <InReviewBadge /> : null}</span>
          <span className="truncate">{meta.inRange ? meta.summary : null}</span>
          <span className="truncate">
            {meta.author}
            <span aria-hidden> · </span>
            <span className="tabular-nums">{day}</span>
          </span>
          <span className="min-w-[6.5rem] pl-2 text-right tabular-nums">
            {meta.lines === 1
              ? `Line ${meta.start}`
              : `Lines ${meta.start}–${meta.start + meta.lines - 1}`}
          </span>
        </div>
      </TooltipTrigger>
      <TooltipContent side="top" align="start" className="max-w-[min(32rem,calc(100vw-2rem))]">
        {meta.summary ? <span className="block">{meta.summary}</span> : null}
        <span className="block text-background/70">
          {meta.author}
          <span aria-hidden> · </span>
          <span className="tabular-nums">{day}</span>
        </span>
      </TooltipContent>
    </Tooltip>
  );
}

/**
 * Moved lines are not new code. A slate wash, a slate gutter bar, and plain line numbers keep them
 * apart from real adds and deletes. The bar and the number colour read Pierre's add/del base, so
 * the rule points that base at `--moved` for these lines only.
 */
function movedLinesCss(moves: readonly MovedMark[] | undefined): string {
  if (!moves?.length) return "";
  return (
    [
      ["change-deletion", "old"],
      ["change-addition", "new"],
    ] as const
  )
    .map(([type, side]) => {
      const nums = moves
        .filter((move) => move.side === side)
        .flatMap((move) =>
          Array.from({ length: move.end - move.line + 1 }, (_, offset) => move.line + offset),
        );
      if (!nums.length) return "";
      const match = nums
        .map((lineNumber) => `[data-line="${lineNumber}"],[data-column-number="${lineNumber}"]`)
        .join(",");
      return `[data-line-type="${type}"]:is(${match}) {
  --diffs-deletion-base: var(--moved) !important;
  --diffs-addition-base: var(--moved) !important;
  background-color: color-mix(in srgb, var(--moved) 14%, var(--diff-canvas)) !important;
}
[data-line-type="${type}"][data-column-number]:is(${match}) {
  background-color: color-mix(in srgb, var(--moved) 14%, var(--diff-canvas)) !important;
  color: color-mix(in srgb, var(--diff-fg) 80%, transparent) !important;
}`;
    })
    .join("\n");
}

export const PierreFile = memo(function PierreFile({
  path,
  contents,
  wrap,
  annotations,
  extraCss,
  onGutterWidth,
}: {
  path: string;
  contents: string;
  wrap: boolean;
  annotations?: FileAnnotation[];
  /** Extra CSS for Pierre's shadow tree, such as blame gutter tints. */
  extraCss?: string;
  /** Width of the line-number gutter once Pierre has painted it. */
  onGutterWidth?: (width: number) => void;
}) {
  const { resolved } = useTheme();
  const onGutterRef = useRef(onGutterWidth);
  onGutterRef.current = onGutterWidth;
  const hasAnnotations = annotations !== undefined;
  const file = useMemo(
    () => ({
      name: path,
      contents,
      cacheKey: `${path}:${patchKey(contents)}:${annotations?.length ?? 0}`,
    }),
    [annotations?.length, contents, path],
  );
  const options = useMemo(
    () => ({
      ...BASE_OPTIONS,
      themeType: resolved,
      overflow: wrap ? ("wrap" as const) : ("scroll" as const),
      onPostRender: (node: HTMLElement, _instance: unknown, phase: string) => {
        if (phase === "unmount") return;
        const cell = (node.shadowRoot ?? node).querySelector("[data-column-number]");
        if (cell !== null) onGutterRef.current?.(cell.getBoundingClientRect().width);
      },
      unsafeCSS: [PIERRE_UNSAFE_CSS, hasAnnotations ? BLAME_CSS : "", extraCss ?? ""].join("\n"),
    }),
    [extraCss, hasAnnotations, resolved, wrap],
  );
  return (
    <div className="min-h-0 min-w-0">
      <File
        className="block w-full"
        file={file}
        options={options}
        lineAnnotations={annotations}
        renderAnnotation={annotations === undefined ? undefined : renderBlameAnnotation}
      />
    </div>
  );
});

export function PierreFileDiff(props: {
  path: string;
  /** The base path of a renamed file. Comments on its old side name this path. */
  oldPath?: string;
  patch: string;
  /** All visible diff-block patches for this file (when focus cuts slice one file into blocks). */
  siblingPatches?: readonly string[];
  split: boolean;
  wrap: boolean;
  splitRatio: number;
  onSplitRatio: (ratio: number) => void;
  /** False for grouped subset patches. Full-file blobs do not match those patches. */
  hydrate?: boolean;
  /** One block of a focused file. Separators show no line counts. */
  excerpt?: boolean;
  /** Digits of the file's largest line number, so every block of one file has the same gutter. */
  gutterDigits?: number;
  comments?: FileComment[];
  moves?: readonly MovedMark[];
  notes?: readonly LetteredNote[];
  focusCommentId?: string;
  /** A new file. Its lines keep the green gutter but drop the green line wash. */
  added?: boolean;
  /** Bumped on in-app Refresh so full-file hydration revalidates even when the patch is unchanged. */
  refreshId?: number;
}) {
  const {
    path,
    oldPath,
    patch,
    siblingPatches,
    split,
    wrap,
    splitRatio,
    onSplitRatio,
    hydrate = true,
    excerpt = false,
    gutterDigits,
    comments,
    moves,
    notes,
    focusCommentId,
    added = false,
    refreshId,
  } = props;
  const { resolved } = useTheme();
  const parsed = useMemo(() => {
    if (patch.trim() === "") return undefined;
    try {
      return parsePatchFiles(patch, `comprehende:${path}:${patchKey(patch)}`)[0]?.files[0];
    } catch (cause: unknown) {
      console.error(cause);
      return undefined;
    }
  }, [patch, path]);
  const [fileDiff, setFileDiff] = useState(parsed);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const pinRef = useRef<GapPin | null>(null);
  const pinGen = useRef(0);

  useEffect(() => setFileDiff(parsed), [parsed]);
  useEffect(() => {
    if (parsed === undefined || !hydrate || !canHydrateDiff(parsed)) return;
    let cancelled = false;
    void loadDiffFiles(parsed)
      .then((files) => {
        if (cancelled || !parsed.isPartial) return;
        try {
          setFileDiff(hydratePartialDiff("clone", parsed, files));
        } catch (cause: unknown) {
          // Keep the parsed subset patch. Full blobs only match when this group has every hunk.
          console.error(cause);
        }
      })
      .catch((cause: unknown) => console.error(cause));
    return () => {
      cancelled = true;
    };
  }, [parsed, hydrate, refreshId]);

  const rendered = fileDiff !== undefined;
  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (wrapper === null) return;
    const onClick = (event: MouseEvent) => {
      const composed = event.composedPath();
      if (isPlainDownClick(composed, event.shiftKey)) return;
      const sep = gapSeparator(composed);
      const index = sep?.getAttribute("data-expand-index");
      const scroller = reviewScroller(wrapper);
      if (sep === undefined || index == null || scroller === undefined) return;
      pinGen.current += 1;
      pinRef.current = {
        scroller,
        top: sep.getBoundingClientRect().top,
        index,
        scrollHeight: scroller.scrollHeight,
        createdAt: Date.now(),
      };
    };
    wrapper.addEventListener("click", onClick, true);
    return () => wrapper.removeEventListener("click", onClick, true);
  }, [rendered]);

  const { comments: yourComments } = useReviewComments();
  const [draft, setDraft] = useState<LineTarget | null>(null);
  // Pierre's "+" grows its current selection, so clear selectedLines when the draft closes.
  const draftLines = useMemo(() => (draft === null ? null : selectedRange(draft)), [draft]);
  const siblingHunks = useMemo(
    () =>
      siblingPatches === undefined
        ? undefined
        : siblingPatches.flatMap((sibling) =>
            patchSpans(sibling).map((span) => ({
              deletionStart: span.old.from,
              deletionCount: span.old.to - span.old.from,
              additionStart: span.new.from,
              additionCount: span.new.to - span.new.from,
            })),
          ),
    [siblingPatches],
  );

  const annotations = useMemo(() => {
    const onDone = () => setDraft(null);
    const hunks = fileDiff?.hunks ?? [];
    const placedNotes = (notes ?? []).map((note) => ({
      item: note,
      side: note.side,
      line: note.line,
    }));
    const placedComments = comments
      ? [...commentsByLine(comments).values()].flatMap((list) =>
          list.map((comment) => ({ item: comment, side: comment.side, line: comment.line })),
        )
      : [];
    const placedYours = lineCommentsOn(yourComments, { path, oldPath }).flatMap((comment) => {
      const line = anchorLineInHunks(hunks, comment.target, siblingHunks);
      return line === undefined ? [] : [{ item: comment, side: comment.target.side, line }];
    });
    const placedMoves = (moves ?? []).map((mark) => ({
      side: mark.side,
      anchor: mark.anchor,
      label: movedMarkLabel(path, mark),
    }));
    const draftLine = draft === null ? undefined : anchorLineInHunks(hunks, draft, siblingHunks);
    return buildRowAnnotations({
      notes: placedNotes,
      comments: placedComments,
      yours: placedYours,
      draft:
        draft !== null && draftLine !== undefined
          ? { target: draft, side: draft.side, line: draftLine }
          : null,
      moves: placedMoves,
      focusCommentId,
      onDone,
    });
  }, [
    comments,
    draft,
    fileDiff?.hunks,
    focusCommentId,
    moves,
    notes,
    oldPath,
    path,
    siblingHunks,
    yourComments,
  ]);

  const onCommentRef = useRef((range: SelectedLineRange) =>
    setDraft(lineTargetFromRange({ path, oldPath }, range)),
  );
  onCommentRef.current = (range: SelectedLineRange) =>
    setDraft(lineTargetFromRange({ path, oldPath }, range));

  const splitPanes = fileDiff !== undefined && split && splitHasTwoSides(fileDiff.type);
  const options = useMemo(
    () => ({
      ...BASE_OPTIONS,
      themeType: resolved,
      diffStyle: splitPanes ? ("split" as const) : ("unified" as const),
      overflow: wrap ? ("wrap" as const) : ("scroll" as const),
      lineDiffType: "none" as const,
      // Pierre's expandUnchanged paints every gap open. Leave it off.
      expansionLineCount: EXPANSION_LINE_COUNT,
      // A focused file renders hunk by hunk with its own hidden-lines rows. Pierre's gap count
      // there would include changed lines the cut hides, so a plain bar marks real gaps.
      hunkSeparators: excerpt ? ("simple" as const) : GAP_SEPARATOR,
      ...(hydrate ? { loadDiffFiles } : {}),
      unsafeCSS: `${PIERRE_UNSAFE_CSS}\n${GAP_CSS}\n${added ? ADDED_FILE_CSS : ""}\n${movedLinesCss(moves)}`,
      onPostRender: (node: HTMLElement, _instance: unknown, phase: string) => {
        if (phase === "unmount" || pinRef.current === null) return;
        const pin = pinRef.current;
        const gen = pinGen.current;
        pinRef.current = null;
        watchGapPin(
          pin,
          node,
          () => pinGen.current === gen,
          () => undefined,
        );
      },
      enableGutterUtility: true,
      onGutterUtilityClick: (range: SelectedLineRange) => onCommentRef.current(range),
    }),
    [added, excerpt, hydrate, moves, resolved, splitPanes, wrap],
  );

  const diffEl = useMemo(
    () =>
      fileDiff === undefined ? null : (
        <FileDiff
          className="block w-full"
          fileDiff={fileDiff}
          options={options}
          lineAnnotations={annotations}
          selectedLines={draftLines}
          renderAnnotation={annotations === undefined ? undefined : renderRowAnnotation}
        />
      ),
    [annotations, draftLines, fileDiff, options],
  );

  if (fileDiff === undefined) {
    return <p className="px-3 py-2 text-xs text-warn">Could not render this git patch.</p>;
  }
  return (
    <div
      ref={wrapperRef}
      className="relative min-w-0"
      style={
        {
          "--comprehende-split-left": `${splitRatio}fr`,
          "--comprehende-split-right": `${1 - splitRatio}fr`,
          "--diffs-min-number-column-width":
            gutterDigits === undefined ? undefined : `${gutterDigits}ch`,
        } as CSSProperties
      }
    >
      {diffEl}
      {splitPanes ? <SplitResizeHandle ratio={splitRatio} onRatio={onSplitRatio} /> : null}
    </div>
  );
}

const snippetFile = (code: Snippet, contents = code.value, salt = "") => ({
  name: "code",
  contents,
  lang:
    (code.lang === null ? undefined : fenceLanguage(code.lang, EXTENSION_TO_FILE_FORMAT)) ?? "text",
  cacheKey: `snippet:${salt}:${code.lang ?? ""}:${patchKey(contents)}`,
});

const snippetLineCount = (value: string) => (value === "" ? 0 : value.split("\n").length);

function shiftHunkLines(
  diff: FileDiffMetadata,
  delShift: number,
  addShift: number,
): FileDiffMetadata {
  return {
    ...diff,
    hunks: diff.hunks.map((hunk) => ({
      ...hunk,
      collapsedBefore: 0,
      deletionStart: hunk.deletionCount > 0 ? hunk.deletionStart + delShift : hunk.deletionStart,
      additionStart: hunk.additionCount > 0 ? hunk.additionStart + addShift : hunk.additionStart,
    })),
  };
}

function useSnippetAnnotations(commenting: SnippetCommentContext | undefined) {
  const draftLines = useMemo(() => {
    if (commenting === undefined || commenting.draft === null) return null;
    const span = commenting.spans[commenting.draft.side];
    if (
      span === undefined ||
      commenting.draft.end < span.start ||
      commenting.draft.end > span.end
    ) {
      return null;
    }
    return selectedRange({
      ...commenting.draft,
      start: Math.max(span.start, commenting.draft.start),
    });
  }, [commenting]);

  const annotations = useMemo(
    () =>
      commenting === undefined
        ? undefined
        : buildRowAnnotations({
            notes: commenting.pins.notes,
            comments: commenting.pins.comments,
            yours: commenting.pins.yours,
            draft:
              commenting.draft !== null && draftLines !== null
                ? {
                    target: commenting.draft,
                    side: commenting.draft.side,
                    line: commenting.draft.end,
                    body: commenting.draftBody,
                    onBodyChange: commenting.onDraftBodyChange,
                  }
                : null,
            focusCommentId: commenting.focusCommentId,
            onDone: commenting.onDone,
          }),
    [commenting, draftLines],
  );

  return { annotations, draftLines };
}

export const PierreSnippet = memo(function PierreSnippet({
  code,
  wrap,
  side = "new",
  plainNumbers = false,
  commenting,
}: {
  code: Snippet;
  wrap: boolean;
  side?: "old" | "new";
  /** True for context or moved code blocks, keeping gutter line numbers neutral instead of green/red. */
  plainNumbers?: boolean;
  commenting?: SnippetCommentContext;
}) {
  const { resolved } = useTheme();
  const commentable =
    commenting !== undefined && code.value.length > 0 && code.startLine !== undefined;
  const onCommentRef = useRef(commenting?.onComment);
  onCommentRef.current = commenting?.onComment;
  const { annotations, draftLines } = useSnippetAnnotations(commentable ? commenting : undefined);

  const file = useMemo(() => (commentable ? undefined : snippetFile(code)), [code, commentable]);
  const fileDiff = useMemo(() => {
    if (!commentable || code.startLine === undefined) return undefined;
    const body = `${code.value}\n`;
    const filled = snippetFile(code, body, `${side}:${code.startLine}`);
    const empty = snippetFile(code, "", `empty:${side}:${code.startLine}`);
    const parsed =
      side === "old" ? parseDiffFromFile(filled, empty) : parseDiffFromFile(empty, filled);
    const shift = code.startLine - 1;
    return shiftHunkLines(parsed, side === "old" ? shift : 0, side === "new" ? shift : 0);
  }, [code, commentable, side]);

  const fileOptions = useMemo(
    () => ({
      ...SNIPPET_OPTIONS,
      themeType: resolved,
      overflow: wrap ? ("wrap" as const) : ("scroll" as const),
    }),
    [resolved, wrap],
  );
  const diffOptions = useMemo(
    () => ({
      ...BASE_OPTIONS,
      themeType: resolved,
      diffStyle: "unified" as const,
      diffIndicators: "none" as const,
      disableLineNumbers: false,
      overflow: wrap ? ("wrap" as const) : ("scroll" as const),
      lineDiffType: "none" as const,
      unsafeCSS: `${PIERRE_UNSAFE_CSS}\n${SNIPPET_PLAIN_CSS}\n${plainNumbers ? SNIPPET_NEUTRAL_NUMBERS_CSS : ""}`,
      enableGutterUtility: true,
      onGutterUtilityClick: (range: SelectedLineRange) => onCommentRef.current?.(range),
    }),
    [plainNumbers, resolved, wrap],
  );

  if (fileDiff !== undefined) {
    return (
      <FileDiff
        className="block w-full"
        fileDiff={fileDiff}
        options={diffOptions}
        lineAnnotations={annotations}
        selectedLines={draftLines}
        renderAnnotation={annotations === undefined ? undefined : renderRowAnnotation}
      />
    );
  }
  return <File className="block w-full" file={file!} options={fileOptions} />;
});

export const PierreSnippetDiff = memo(function PierreSnippetDiff({
  before,
  after,
  split,
  wrap,
  commenting,
}: {
  before: Snippet;
  after: Snippet;
  split: boolean;
  wrap: boolean;
  commenting?: SnippetCommentContext;
}) {
  const { resolved } = useTheme();
  const commentable =
    commenting !== undefined && before.startLine !== undefined && after.startLine !== undefined;
  const onCommentRef = useRef(commenting?.onComment);
  onCommentRef.current = commenting?.onComment;
  const { annotations, draftLines } = useSnippetAnnotations(commentable ? commenting : undefined);

  const fileDiff = useMemo(() => {
    const beforeBody = before.value === "" ? "" : `${before.value}\n`;
    const afterBody = after.value === "" ? "" : `${after.value}\n`;
    const context = Math.max(snippetLineCount(before.value), snippetLineCount(after.value), 1);
    const parsed = parseDiffFromFile(
      snippetFile(before, beforeBody, `before:${before.startLine ?? 1}`),
      snippetFile(after, afterBody, `after:${after.startLine ?? 1}`),
      { context },
    );
    if (!commentable || before.startLine === undefined || after.startLine === undefined) {
      return parsed;
    }
    return shiftHunkLines(parsed, before.startLine - 1, after.startLine - 1);
  }, [after, before, commentable]);
  const options = useMemo(
    () => ({
      ...BASE_OPTIONS,
      disableLineNumbers: !commentable,
      unsafeCSS: PIERRE_UNSAFE_CSS,
      themeType: resolved,
      diffStyle: split ? ("split" as const) : ("unified" as const),
      overflow: wrap ? ("wrap" as const) : ("scroll" as const),
      lineDiffType: "none" as const,
      expandUnchanged: !commentable,
      ...(commentable
        ? {
            enableGutterUtility: true,
            onGutterUtilityClick: (range: SelectedLineRange) => onCommentRef.current?.(range),
          }
        : {}),
    }),
    [commentable, resolved, split, wrap],
  );
  return (
    <FileDiff
      className="block w-full"
      fileDiff={fileDiff}
      options={options}
      lineAnnotations={annotations}
      selectedLines={draftLines}
      renderAnnotation={annotations === undefined ? undefined : renderRowAnnotation}
    />
  );
});

export function SplitResizeHandle({
  ratio,
  onRatio,
}: {
  ratio: number;
  onRatio: (ratio: number) => void;
}) {
  const drag = useRef<{ startX: number; start: number; width: number } | null>(null);
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize split diff"
      aria-valuemin={20}
      aria-valuemax={80}
      aria-valuenow={Math.round(ratio * 100)}
      tabIndex={0}
      className={cn(
        "absolute inset-y-0 z-10 flex w-3 -translate-x-1/2 cursor-col-resize touch-none items-center justify-center select-none",
        "after:absolute after:inset-y-0 after:w-px after:bg-border hover:after:bg-primary/70 motion-safe:after:transition-colors",
      )}
      style={{ left: `${ratio * 100}%` }}
      onPointerDown={(event) => {
        const parent = event.currentTarget.parentElement;
        if (parent === null) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = {
          startX: event.clientX,
          start: ratio,
          width: parent.getBoundingClientRect().width,
        };
      }}
      onPointerMove={(event) => {
        if (drag.current !== null && drag.current.width > 0) {
          onRatio(
            clampSplitRatio(
              drag.current.start + (event.clientX - drag.current.startX) / drag.current.width,
            ),
          );
        }
      }}
      onPointerUp={() => {
        drag.current = null;
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
      onDoubleClick={() => onRatio(0.5)}
      onKeyDown={(event) => {
        const next = nextSplitRatioForKey(event.key, ratio);
        if (next !== null) {
          event.preventDefault();
          onRatio(next);
        }
      }}
    >
      <div className="z-10 flex h-8 w-3 items-center justify-center rounded-sm border border-border bg-card">
        <GripVerticalIcon className="size-2.5 text-muted-foreground" />
      </div>
    </div>
  );
}

function nextSplitRatioForKey(key: string, ratio: number): number | null {
  if (key === "ArrowLeft") return clampSplitRatio(ratio - 0.05);
  if (key === "ArrowRight") return clampSplitRatio(ratio + 0.05);
  if (key === "Home" || key === "Enter") return 0.5;
  return null;
}
