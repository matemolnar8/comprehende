import { Fragment, useEffect, useId, useMemo, useState, type MouseEvent } from "react";
import { ChevronDownIcon, Maximize2Icon } from "lucide-react";
import { isMarkdownPath } from "../../api/markdown.ts";
import { basename, type FocusRange } from "../../schema/types.ts";
import { fetchPatch } from "../api.ts";
import { PierreFileDiff } from "../PierreDiff.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Tip } from "@/components/ui/tooltip.tsx";
import {
  fileFocus,
  focusBlocks,
  gutterDigits,
  hunkGaps,
  onFile,
  toggleHunk,
  type LetteredNote,
} from "../lib/focus.ts";
import { IMAGE_STATUS, IMAGE_TONE_CLASS, type GroupFile } from "../lib/group-files.ts";
import { isPureRelocation, movedMarks, relocationWord } from "../lib/relocation.ts";
import { useReview } from "../lib/review-ctx.tsx";
import { useMarkdownView } from "../lib/theme.ts";
import { cn } from "../lib/utils.ts";
import { areKeysViewed, fileViewedKeys } from "../lib/viewed-files.ts";
import { waitCopy } from "../lib/wait.ts";
import { DiffStat } from "./DiffStat.tsx";
import { ImageDiff, ImageModeControl } from "./ImageDiff.tsx";
import { InlineMd } from "./InlineMd.tsx";
import {
  MarkdownDiff,
  MarkdownViewControl,
  useMarkdownRows,
  type MarkdownDraft,
} from "./MarkdownDiff.tsx";
import { FocusBar, HiddenLines, HunkGap } from "./NotePin.tsx";
import { ViewedToggle } from "./ViewedToggle.tsx";
import { WaitMark } from "./WaitMark.tsx";

const motion = "duration-[var(--motion)] ease-[var(--motion-ease)]";

export function HunkView({
  file,
  active,
  focus,
  notes,
  fileNote,
}: {
  file: GroupFile;
  active: boolean;
  focus?: readonly FocusRange[];
  notes?: readonly LetteredNote[];
  fileNote?: string;
}) {
  const {
    effectiveSplit: split,
    splitRatio,
    wrap,
    refreshId,
    viewedKeys,
    onSplitRatio,
    onOpenFile,
    onSetViewed,
    comments,
    focusCommentId,
  } = useReview();
  const viewedKeysForFile = useMemo(() => fileViewedKeys(file), [file]);
  const viewed = areKeysViewed(viewedKeysForFile, viewedKeys);
  const deferred = file.kind === "lockfile";
  const [collapsed, setCollapsed] = useState(viewed || deferred);
  const [loadedPatch, setLoadedPatch] = useState<{ path: string; patch: string } | null>(null);
  const [patchError, setPatchError] = useState<string | null>(null);
  const patch =
    file.patch !== "" ? file.patch : loadedPatch?.path === file.path ? loadedPatch.patch : "";
  const [imageCardWidth, setImageCardWidth] = useState<number>();
  const label = file.oldPath !== undefined ? `${file.oldPath} → ${file.path}` : file.path;
  const name = basename(file.path);
  const labelDir = label.slice(0, label.length - name.length);
  const word = relocationWord(file);
  const pure = isPureRelocation(file);
  const moves = useMemo(() => movedMarks(file.hunks), [file.hunks]);
  const bodyId = useId();

  const fileComments = useMemo(
    () => comments.filter((comment) => comment.path === file.path || comment.path === file.oldPath),
    [comments, file.oldPath, file.path],
  );
  const focused =
    focusCommentId !== undefined && fileComments.some((comment) => comment.id === focusCommentId);
  const lineNotes = useMemo(
    () => (notes ?? []).filter((note) => onFile(note, file)),
    [file, notes],
  );
  const hunkFocus = useMemo(
    () =>
      file.kind === "text"
        ? fileFocus(
            file.hunks,
            (focus ?? []).filter((range) => onFile(range, file)),
          )
        : [],
    [file, focus],
  );
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const [mdDraft, setMdDraft] = useState<MarkdownDraft | null>(null);
  useEffect(() => setMdDraft(null), [file.path]);
  const blocks = useMemo(
    () => focusBlocks(patch, file.hunks, hunkFocus, open, lineNotes),
    [file.hunks, hunkFocus, lineNotes, open, patch],
  );
  const allDiffPatches = useMemo(
    () => blocks?.flatMap((block) => (block.kind === "diff" ? [block.patch] : [])),
    [blocks],
  );
  const gaps = useMemo(() => hunkGaps(blocks ?? [], file.hunks), [blocks, file.hunks]);
  const digits = useMemo(() => gutterDigits(file.hunks), [file.hunks]);
  const markdown = file.kind === "text" && !pure && isMarkdownPath(file.path);
  const markdownView = useMarkdownView();
  // Null when a side cannot be read: the source diff still shows the change.
  const markdownRows = useMarkdownRows(file, markdown && markdownView === "rendered" && !collapsed);
  const rendered = markdown && markdownView === "rendered" && markdownRows !== null;

  useEffect(() => setCollapsed(viewed || deferred), [deferred, viewed]);
  useEffect(() => {
    if (focused) setCollapsed(false);
  }, [focused]);
  useEffect(() => {
    if (collapsed || !deferred) return;
    let cancelled = false;
    setPatchError(null);
    void fetchPatch(file.path)
      .then((next) => {
        if (!cancelled) setLoadedPatch({ path: file.path, patch: next.patch });
      })
      .catch((cause: unknown) => {
        if (!cancelled) setPatchError(cause instanceof Error ? cause.message : String(cause));
      });
    return () => {
      cancelled = true;
    };
  }, [collapsed, deferred, file.path, refreshId]);

  const toggleCollapsed = (event: MouseEvent) => {
    if (
      event.target instanceof Element &&
      event.target.closest("button, input, label, a") !== null
    ) {
      return;
    }
    setCollapsed((current) => !current);
  };

  const compare =
    file.kind === "image" && !collapsed && file.status !== "added" && file.status !== "deleted";
  const imageStatus = file.kind === "image" ? IMAGE_STATUS[file.status] : undefined;
  const meta = fileMetaLabel(file, imageStatus, pure);
  const diffCommon = {
    path: file.path,
    oldPath: file.oldPath,
    added: file.status === "added",
    split,
    wrap,
    splitRatio,
    onSplitRatio,
    comments: fileComments,
    moves,
    notes: lineNotes,
    focusCommentId,
  };

  return (
    <article
      className={cn(
        "min-w-0 overflow-hidden rounded-lg border bg-card transition-[border-color]",
        motion,
        active ? "border-primary/50" : "border-border",
      )}
      data-hunk={file.firstIndex}
      style={
        imageCardWidth !== undefined ? { maxWidth: `max(${imageCardWidth}px, 24rem)` } : undefined
      }
    >
      <header
        className={cn(
          "sticky top-0 z-10 bg-card px-3 py-2",
          file.kind === "image" && "@container/card",
          !pure && "cursor-pointer",
          !collapsed && !pure && "border-b border-border",
        )}
        onClick={pure ? undefined : toggleCollapsed}
      >
        <div className="flex min-h-7 min-w-0 flex-wrap items-center gap-x-2 gap-y-1 min-[800px]:flex-nowrap @max-[36rem]/card:flex-wrap">
          {pure ? null : (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="text-muted-foreground [&_svg:not([class*='size-'])]:size-4"
              aria-expanded={!collapsed}
              aria-controls={bodyId}
              aria-label={collapsed ? "Expand file" : "Collapse file"}
              onClick={() => setCollapsed((current) => !current)}
            >
              <ChevronDownIcon
                className={cn("transition-transform", motion, collapsed && "-rotate-90")}
              />
            </Button>
          )}
          <Tip label="Open the full file">
            <Button
              type="button"
              variant="link"
              className={cn(
                "h-auto min-w-0 max-w-full shrink justify-start p-0 text-left font-mono text-xs text-foreground underline-offset-[3px] transition-colors hover:text-primary hover:underline focus-visible:text-primary min-[800px]:text-[13px] @max-[36rem]/card:flex-1",
                motion,
                viewed && "text-muted-foreground",
              )}
              onClick={() => onOpenFile(file.path)}
            >
              <span className="flex min-w-0">
                {labelDir === "" ? null : (
                  // Cut from the start: the last folder tells same-named files apart.
                  <span dir="rtl" className="min-w-[2ch] truncate">
                    <bdi>{labelDir.replace(/\/$/, "")}</bdi>
                  </span>
                )}
                <span className="min-w-0 shrink-0 truncate">
                  {labelDir.endsWith("/") ? "/" : null}
                  {name}
                </span>
              </span>
            </Button>
          </Tip>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="-my-1.5 -mr-2 ml-auto h-10 min-w-10 shrink-0 font-normal text-muted-foreground min-[800px]:hidden"
            aria-label="Open file"
            onClick={() => onOpenFile(file.path)}
          >
            <Maximize2Icon className="size-4" />
            Open
          </Button>
          <div
            className={cn(
              "flex basis-full items-center gap-x-2 min-[800px]:contents @max-[36rem]/card:flex",
              !pure && "pl-8",
            )}
          >
            {file.kind === "text" && !pure ? (
              <DiffStat removed={file.removed} added={file.added} />
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="hidden shrink-0 font-normal text-muted-foreground hover:text-foreground min-[800px]:inline-flex @max-[36rem]/card:-ml-1.5 [&_svg:not([class*='size-'])]:size-3.5"
              onClick={() => onOpenFile(file.path)}
            >
              <Maximize2Icon />
              Open file
            </Button>
            <div className="contents min-[800px]:ml-auto min-[800px]:flex min-[800px]:shrink-0 min-[800px]:items-center min-[800px]:gap-4">
              {markdown ? <MarkdownViewControl size="sm" /> : null}
              {meta !== null ? (
                <span
                  className={cn(
                    "text-xs whitespace-nowrap tabular-nums",
                    IMAGE_TONE_CLASS[imageStatus?.tone ?? "muted"],
                  )}
                >
                  {meta}
                </span>
              ) : null}
              <span className="ml-auto flex min-[800px]:ml-0">
                <ViewedToggle
                  viewed={viewed}
                  onChange={(next) => onSetViewed(viewedKeysForFile, next)}
                />
              </span>
            </div>
          </div>
        </div>
        {word !== undefined || fileNote !== undefined || compare ? (
          <div className={cn("mt-1 flex flex-wrap items-center gap-2", !pure && "pl-8")}>
            {word !== undefined ? (
              <Badge variant="outline" className="shrink-0 font-medium">
                {word}
                {file.relocation?.similarity !== undefined ? (
                  <span className="font-normal tabular-nums text-muted-foreground">
                    {file.relocation.similarity}%
                  </span>
                ) : null}
              </Badge>
            ) : null}
            {fileNote !== undefined ? (
              <p className="min-w-0 text-[13px] leading-snug text-foreground/85">
                <InlineMd text={fileNote} />
              </p>
            ) : null}
            {compare ? (
              <div className="ml-auto">
                <ImageModeControl />
              </div>
            ) : null}
          </div>
        ) : null}
      </header>
      {pure ? null : (
        <div id={bodyId} hidden={collapsed}>
          <HunkBody
            collapsed={collapsed}
            file={file}
            patch={patch}
            patchError={patchError}
            deferred={deferred}
            rendered={rendered}
            markdownRows={markdownRows}
            mdDraft={mdDraft}
            onMdDraftChange={setMdDraft}
            blocks={blocks}
            allDiffPatches={allDiffPatches}
            gaps={gaps}
            digits={digits}
            refreshId={refreshId}
            diffCommon={diffCommon}
            onCardWidth={setImageCardWidth}
            onToggleHunk={(bar) => setOpen((current) => toggleHunk(current, bar))}
            onShowHidden={(key) => setOpen((current) => new Set([...current, key]))}
          />
        </div>
      )}
    </article>
  );
}

function fileMetaLabel(
  file: GroupFile,
  imageStatus: (typeof IMAGE_STATUS)[GroupFile["status"]] | undefined,
  pure: boolean,
): string | null {
  if (imageStatus !== undefined) return imageStatus.label;
  if (file.kind === "lockfile") return "Lockfile";
  if (pure) return null;
  return file.hunkCount === 1 ? "1 hunk" : `${file.hunkCount} hunks`;
}

function HunkBody({
  collapsed,
  file,
  patch,
  patchError,
  deferred,
  rendered,
  markdownRows,
  mdDraft,
  onMdDraftChange,
  blocks,
  allDiffPatches,
  gaps,
  digits,
  refreshId,
  diffCommon,
  onCardWidth,
  onToggleHunk,
  onShowHidden,
}: {
  collapsed: boolean;
  file: GroupFile;
  patch: string;
  patchError: string | null;
  deferred: boolean;
  rendered: boolean;
  markdownRows: ReturnType<typeof useMarkdownRows>;
  mdDraft: MarkdownDraft | null;
  onMdDraftChange: (
    next: MarkdownDraft | null | ((current: MarkdownDraft | null) => MarkdownDraft | null),
  ) => void;
  blocks: ReturnType<typeof focusBlocks>;
  allDiffPatches: readonly string[] | undefined;
  gaps: ReturnType<typeof hunkGaps>;
  digits: number;
  refreshId: number;
  diffCommon: {
    path: string;
    oldPath: string | undefined;
    added: boolean;
    split: boolean;
    wrap: boolean;
    splitRatio: number;
    onSplitRatio: (ratio: number) => void;
    comments: ReturnType<typeof useReview>["comments"];
    moves: ReturnType<typeof movedMarks>;
    notes: readonly LetteredNote[];
    focusCommentId: string | undefined;
  };
  onCardWidth: (width: number) => void;
  onToggleHunk: (
    bar: Extract<NonNullable<ReturnType<typeof focusBlocks>>[number], { kind: "bar" }>,
  ) => void;
  onShowHidden: (key: string) => void;
}) {
  if (collapsed) return null;
  if (file.kind === "image") {
    return <ImageDiff path={file.path} status={file.status} onCardWidth={onCardWidth} />;
  }
  if (patchError !== null) {
    return <p className="px-3 py-2 text-sm text-warn">{patchError}</p>;
  }
  if (deferred && patch === "") {
    return <WaitMark label={waitCopy.lockfile} />;
  }
  if (rendered && markdownRows === undefined) {
    return <WaitMark label={waitCopy.file} />;
  }
  const activeBlocks = blocks ?? [{ kind: "diff", key: "file", patch } as const];
  return (
    <>
      {activeBlocks.map((block) => {
        const gap = gaps.get(block.key);
        return (
          <Fragment key={block.key}>
            {gap !== undefined ? <HunkGap lines={gap} /> : null}
            <HunkBlockView
              block={block}
              allDiffPatches={allDiffPatches}
              fileComplete={file.complete}
              hasFocusBlocks={blocks !== undefined}
              digits={digits}
              refreshId={refreshId}
              rendered={rendered}
              markdownRows={markdownRows}
              mdDraft={mdDraft}
              onMdDraftChange={onMdDraftChange}
              diffCommon={diffCommon}
              onToggleHunk={onToggleHunk}
              onShowHidden={onShowHidden}
            />
          </Fragment>
        );
      })}
    </>
  );
}

function HunkBlockView({
  block,
  allDiffPatches,
  fileComplete,
  hasFocusBlocks,
  digits,
  refreshId,
  rendered,
  markdownRows,
  mdDraft,
  onMdDraftChange,
  diffCommon,
  onToggleHunk,
  onShowHidden,
}: {
  block: NonNullable<ReturnType<typeof focusBlocks>>[number];
  allDiffPatches: readonly string[] | undefined;
  fileComplete: boolean;
  hasFocusBlocks: boolean;
  digits: number;
  refreshId: number;
  rendered: boolean;
  markdownRows: ReturnType<typeof useMarkdownRows>;
  mdDraft: MarkdownDraft | null;
  onMdDraftChange: (
    next: MarkdownDraft | null | ((current: MarkdownDraft | null) => MarkdownDraft | null),
  ) => void;
  diffCommon: {
    path: string;
    oldPath: string | undefined;
    added: boolean;
    split: boolean;
    wrap: boolean;
    splitRatio: number;
    onSplitRatio: (ratio: number) => void;
    comments: ReturnType<typeof useReview>["comments"];
    moves: ReturnType<typeof movedMarks>;
    notes: readonly LetteredNote[];
    focusCommentId: string | undefined;
  };
  onToggleHunk: (
    bar: Extract<NonNullable<ReturnType<typeof focusBlocks>>[number], { kind: "bar" }>,
  ) => void;
  onShowHidden: (key: string) => void;
}) {
  if (block.kind === "bar") {
    return (
      <FocusBar focus={block.focus} whole={block.whole} onToggle={() => onToggleHunk(block)} />
    );
  }
  if (block.kind === "hidden") {
    return (
      <HiddenLines count={block.count} notes={block.notes} onShow={() => onShowHidden(block.key)} />
    );
  }
  if (rendered && markdownRows !== undefined && markdownRows !== null) {
    return (
      <MarkdownDiff
        {...diffCommon}
        rows={markdownRows}
        patch={block.patch}
        siblingPatches={allDiffPatches}
        draft={mdDraft}
        onDraftChange={onMdDraftChange}
      />
    );
  }
  return (
    <PierreFileDiff
      {...diffCommon}
      patch={block.patch}
      siblingPatches={allDiffPatches}
      hydrate={!hasFocusBlocks && fileComplete}
      excerpt={hasFocusBlocks}
      gutterDigits={hasFocusBlocks ? digits : undefined}
      refreshId={refreshId}
    />
  );
}
