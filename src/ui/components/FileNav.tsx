import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
import {
  CheckIcon,
  ChevronRightIcon,
  FileIcon,
  GripHorizontalIcon,
  PanelRightCloseIcon,
  PanelRightOpenIcon,
} from "lucide-react";
import { basename } from "../../schema/types.ts";
import { Button } from "@/components/ui/button.tsx";
import { Kbd, KbdGroup } from "@/components/ui/kbd.tsx";
import { Tip } from "@/components/ui/tooltip.tsx";
import {
  fileDirname,
  initialRailCollapsed,
  RAIL_NARROW_QUERY,
  readStoredRailCollapsed,
  repeatedNameFolders,
  scrollDeltaToShow,
  writeStoredRailCollapsed,
} from "../lib/file-nav.ts";
import {
  FILES_PANE_RESIZE_KEYS,
  filesPaneBounds,
  nextFilesPaneRatioForKey,
  ratioForFilesHeightPx,
  readStoredFilesPaneRatio,
  resolveFilesHeightPx,
  sameFilesPaneBounds,
  writeStoredFilesPaneRatio,
  type FilesPaneBounds,
} from "../lib/files-pane.ts";
import { fileIndexAtHunk, IMAGE_STATUS, IMAGE_TONE_CLASS } from "../lib/group-files.ts";
import { isHeaderOnly, relocationWord } from "../lib/relocation.ts";
import { useReview } from "../lib/review-ctx.tsx";
import { useScrollEdges } from "../lib/scroll-edges.ts";
import { cn } from "../lib/utils.ts";
import {
  areKeysViewed,
  fileViewedKeys,
  readingFileOf,
  readingStatus,
} from "../lib/viewed-files.ts";
import { DiffStat } from "./DiffStat.tsx";
import { labelText, scrollFade, splitStacked, splitWide } from "./Kicker.tsx";
import { ReadingMark } from "./ReadingMark.tsx";

export function FileStrip({ children }: { children: ReactNode }) {
  const { files, activeHunk, viewedKeys, onScrollToHunk } = useReview();
  const activeIndex = Math.max(0, fileIndexAtHunk(files, activeHunk));
  const paths = files.map((file) => file.path);
  const readingFiles = files.map(readingFileOf);
  const folders = repeatedNameFolders(paths);
  // Up to this many chips wrap onto rows, so each chip shows whole. More scroll in one row.
  const wrap = files.length <= 6;
  const stripRef = useRef<HTMLElement>(null);
  useScrollEdges(stripRef, "x");
  return (
    <div>
      <div className="mb-1.5 flex items-center gap-2">
        <h2 className={cn("m-0 tabular-nums", labelText)}>Files · {files.length}</h2>
        <ReadingMark files={readingFiles} viewed={viewedKeys} />
      </div>
      <div className="relative -mx-4 mb-4">
        <nav
          ref={stripRef}
          aria-label="Files in group"
          className={cn(
            "peer border-y border-border bg-card",
            !wrap &&
              "snap-x snap-mandatory scroll-px-3 overflow-x-auto [scrollbar-width:none] data-more:[mask-image:linear-gradient(to_right,black_calc(100%-2.5rem),rgb(0_0_0/0.5))]",
          )}
        >
          <ul className={cn("flex gap-1 py-2 pl-3", wrap ? "flex-wrap pr-3" : "pr-10")}>
            {files.map((file, index) => {
              const word = relocationWord(file);
              const folder = folders[index];
              return (
                <li key={file.path} className={wrap ? "min-w-0" : "shrink-0 snap-start"}>
                  <button
                    type="button"
                    onClick={() => onScrollToHunk(file.firstIndex)}
                    className={cn(
                      "flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs leading-tight",
                      wrap ? "max-w-full" : "max-w-[12rem]",
                      index === activeIndex
                        ? "border-transparent bg-accent text-foreground"
                        : "border-border text-muted-foreground",
                    )}
                  >
                    {areKeysViewed(fileViewedKeys(file), viewedKeys) ? (
                      <CheckIcon aria-label="Viewed" className="size-3 shrink-0" />
                    ) : null}
                    {word !== undefined ? <span className="shrink-0">{word}</span> : null}
                    <span className="flex min-w-0 font-mono">
                      {folder !== undefined ? (
                        <span className="shrink-0 text-muted-foreground">{folder}</span>
                      ) : null}
                      <span className="truncate">{basename(file.path)}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
        {wrap ? null : (
          <ChevronRightIcon
            aria-hidden
            className="pointer-events-none absolute top-1/2 right-2 hidden size-4 -translate-y-1/2 rounded-full bg-card text-muted-foreground shadow-[0_0_8px_6px_var(--card)] peer-data-more:block"
          />
        )}
      </div>
      <div className="flex flex-col gap-5">{children}</div>
    </div>
  );
}

/** Swallows browser-environment errors (private mode, missing location/matchMedia) with a default. */
function readOrFallback<T>(read: () => T, fallback: T): T {
  try {
    return read();
  } catch {
    return fallback;
  }
}

export function FileRail({ children }: { children: ReactNode }) {
  const { files, activeHunk, viewedKeys } = useReview();
  const activeIndex = Math.max(0, fileIndexAtHunk(files, activeHunk));
  const reading = readingStatus(files.map(readingFileOf), viewedKeys);
  const railRef = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState(() =>
    initialRailCollapsed(
      // ignore a missing location
      readOrFallback(() => window.location.search, ""),
      // private mode: no stored choice
      readOrFallback(readStoredRailCollapsed, null),
      // no matchMedia: stay expanded
      readOrFallback(() => window.matchMedia(RAIL_NARROW_QUERY).matches, false),
    ),
  );

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      writeStoredRailCollapsed(next);
    } catch {
      // quota / private mode: rail state stays in memory
    }
    try {
      const url = new URL(window.location.href);
      if (next) url.searchParams.set("rail", "collapsed");
      else url.searchParams.delete("rail");
      window.history.replaceState(null, "", url);
    } catch {
      // ignore history failures, rail state stays in memory
    }
  };

  useActiveRowInView(railRef, activeIndex, collapsed);

  return (
    <div className="flex min-h-0 gap-3 max-sm:flex-col">
      <div className="flex min-w-0 flex-1 flex-col gap-5">{children}</div>
      {collapsed ? (
        <Tip label="Show the files in this group" side="left">
          <button
            type="button"
            aria-label="Show the files in this group"
            onClick={toggle}
            className={cn(
              "sticky top-4 flex h-8 shrink-0 items-center gap-1.5 self-start rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 max-sm:hidden",
              splitStacked,
            )}
          >
            <PanelRightOpenIcon className="size-4" />
            <span className="text-foreground">Files</span>
            {reading === null ? null : (
              <span className="tabular-nums">
                {reading.viewed}/{reading.total}
              </span>
            )}
          </button>
        </Tip>
      ) : (
        <nav
          aria-label={reading === null ? "Files" : `Files, ${reading.filesLabel}`}
          className={cn(
            "sticky top-4 flex max-h-[calc(100vh-7rem)] w-[13rem] shrink-0 flex-col self-start overflow-hidden rounded-lg border border-border bg-card shadow-card max-[1100px]:w-[11rem] max-sm:h-auto max-sm:max-h-[40vh] max-sm:w-full",
            splitStacked,
          )}
        >
          <div className="flex items-center gap-2 border-b border-border py-1.5 pr-1.5 pl-3">
            <FilesHeading count={files.length} className="min-w-0 flex-1 truncate" />
            <Tip label="Hide the file list">
              <Button
                size="icon-sm"
                variant="ghost"
                className="size-7 shrink-0 text-muted-foreground"
                aria-label="Hide the file list"
                onClick={toggle}
              >
                <PanelRightCloseIcon className="size-4" />
              </Button>
            </Tip>
          </div>
          <div ref={railRef} className="flex-1 overflow-auto px-1 py-2">
            <FileRows activeIndex={activeIndex} />
          </div>
        </nav>
      )}
    </div>
  );
}

const EMPTY_BOUNDS: FilesPaneBounds = {
  availableHeight: 0,
  minFilesPx: 0,
  maxFilesPx: 0,
  canResize: false,
};

function parsePx(value: string): number {
  const n = Number.parseFloat(value);
  return Number.isFinite(n) ? n : 0;
}

function measureFilesPaneBounds(els: {
  asideCol: HTMLElement | null;
  brief: HTMLElement | null;
  briefContent: HTMLElement | null;
  nav: HTMLElement | null;
  header: HTMLElement | null;
  list: HTMLElement | null;
  listContent: HTMLElement | null;
}): FilesPaneBounds {
  const { asideCol, brief, briefContent, nav, header, list, listContent } = els;
  if (
    asideCol === null ||
    brief === null ||
    briefContent === null ||
    nav === null ||
    header === null ||
    list === null ||
    listContent === null
  ) {
    return EMPTY_BOUNDS;
  }
  const maxHeight = Number.parseFloat(getComputedStyle(asideCol).maxHeight);
  if (!Number.isFinite(maxHeight) || maxHeight <= 0) {
    return EMPTY_BOUNDS;
  }
  const briefStyle = getComputedStyle(brief);
  const briefContentHeight =
    briefContent.getBoundingClientRect().height +
    parsePx(briefStyle.paddingTop) +
    parsePx(briefStyle.paddingBottom);
  const navStyle = getComputedStyle(nav);
  const headerStyle = getComputedStyle(header);
  const listStyle = getComputedStyle(list);
  const filesContentHeight =
    parsePx(navStyle.paddingTop) +
    parsePx(navStyle.paddingBottom) +
    parsePx(navStyle.borderTopWidth) +
    parsePx(navStyle.borderBottomWidth) +
    header.getBoundingClientRect().height +
    parsePx(headerStyle.marginTop) +
    parsePx(headerStyle.marginBottom) +
    parsePx(listStyle.paddingTop) +
    parsePx(listStyle.paddingBottom) +
    listContent.getBoundingClientRect().height;
  return filesPaneBounds({
    columnMaxHeight: maxHeight,
    briefContentHeight,
    filesContentHeight,
    handleHeight: 1,
  });
}

type FilesDragState = {
  startY: number;
  startFilesPx: number;
  bounds: FilesPaneBounds;
  moved: boolean;
  latestRatio: number | null;
};

/** The files of a group in the sticky context column. Wide stages only; see `splitWide`. */
export function FileList({
  className,
  asideColRef,
  briefRef,
  briefContentRef,
}: {
  className?: string;
  asideColRef: RefObject<HTMLElement | null>;
  briefRef: RefObject<HTMLElement | null>;
  briefContentRef: RefObject<HTMLElement | null>;
}) {
  const { files, activeHunk, viewedKeys } = useReview();
  const activeIndex = Math.max(0, fileIndexAtHunk(files, activeHunk));
  const readingFiles = files.map(readingFileOf);
  const reading = readingStatus(readingFiles, viewedKeys);
  const navRef = useRef<HTMLElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const listContentRef = useRef<HTMLUListElement>(null);
  const dragRef = useRef<FilesDragState | null>(null);
  const [ratio, setRatio] = useState<number | null>(readStoredFilesPaneRatio);
  const [bounds, setBounds] = useState<FilesPaneBounds>(EMPTY_BOUNDS);
  const [dragging, setDragging] = useState(false);

  const measure = useCallback(() => {
    const next = measureFilesPaneBounds({
      asideCol: asideColRef.current,
      brief: briefRef.current,
      briefContent: briefContentRef.current,
      nav: navRef.current,
      header: headerRef.current,
      list: listRef.current,
      listContent: listContentRef.current,
    });
    setBounds((current) => (sameFilesPaneBounds(current, next) ? current : next));
    return next;
  }, [asideColRef, briefContentRef, briefRef]);

  useLayoutEffect(() => {
    measure();
    const resize = new ResizeObserver(measure);
    for (const el of [asideColRef.current, briefContentRef.current, listContentRef.current]) {
      if (el !== null) resize.observe(el);
    }
    window.addEventListener("resize", measure);
    return () => {
      resize.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [asideColRef, briefContentRef, files, measure]);

  useActiveRowInView(listRef, activeIndex);
  useScrollEdges(listRef);

  const resolvedHeightPx = resolveFilesHeightPx(ratio, bounds);
  const currentFilesPx = resolvedHeightPx ?? bounds.minFilesPx;

  const commitRatio = (next: number | null) => {
    setRatio(next);
    writeStoredFilesPaneRatio(next);
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const nav = navRef.current;
    if (nav === null) return;
    const freshBounds = measure();
    if (!freshBounds.canResize) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
    dragRef.current = {
      startY: event.clientY,
      startFilesPx: nav.getBoundingClientRect().height,
      bounds: freshBounds,
      moved: false,
      latestRatio: ratio,
    };
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (drag === null) return;
    const deltaUp = drag.startY - event.clientY;
    if (deltaUp === 0 && !drag.moved) return;
    drag.moved = true;
    const nextRatio = ratioForFilesHeightPx(drag.startFilesPx + deltaUp, drag.bounds);
    drag.latestRatio = nextRatio;
    setRatio(nextRatio);
  };

  const finishDrag = () => {
    const drag = dragRef.current;
    dragRef.current = null;
    setDragging(false);
    if (drag !== null && drag.moved) {
      writeStoredFilesPaneRatio(drag.latestRatio);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (!FILES_PANE_RESIZE_KEYS.has(event.key)) return;
    const freshBounds = measure();
    const liveFilesPx =
      resolveFilesHeightPx(ratio, freshBounds) ??
      navRef.current?.getBoundingClientRect().height ??
      freshBounds.minFilesPx;
    const next = nextFilesPaneRatioForKey(event.key, liveFilesPx, freshBounds);
    if (next === undefined) return;
    event.preventDefault();
    commitRatio(next);
  };

  return (
    <>
      <FilesResizeHandle
        bounds={bounds}
        currentFilesPx={currentFilesPx}
        dragging={dragging}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onFinishDrag={finishDrag}
        onDoubleClick={() => commitRatio(null)}
        onKeyDown={handleKeyDown}
      />
      <nav
        ref={navRef}
        aria-label={reading === null ? "Files" : `Files, ${reading.filesLabel}`}
        className={cn("min-h-32 flex-1 flex-col", className)}
        style={
          resolvedHeightPx !== null ? { minHeight: `${Math.round(resolvedHeightPx)}px` } : undefined
        }
      >
        <div ref={headerRef} className="mb-1.5 flex shrink-0 items-center gap-2">
          <FilesHeading count={files.length} />
          <ReadingMark files={readingFiles} viewed={viewedKeys} />
        </div>
        {/* Pull rows left so names align with the label; never right, or the sticky column scrolls sideways. */}
        <div
          ref={listRef}
          className={cn(
            "-ml-2 min-h-0 flex-1 snap-y snap-proximity overflow-y-auto overscroll-contain [scrollbar-color:var(--border)_transparent] [scrollbar-gutter:stable] [scrollbar-width:thin]",
            scrollFade,
          )}
        >
          <FileRows activeIndex={activeIndex} listContentRef={listContentRef} />
        </div>
      </nav>
    </>
  );
}

function FilesResizeHandle({
  bounds,
  currentFilesPx,
  dragging,
  onPointerDown,
  onPointerMove,
  onFinishDrag,
  onDoubleClick,
  onKeyDown,
}: {
  bounds: FilesPaneBounds;
  currentFilesPx: number;
  dragging: boolean;
  onPointerDown: (event: PointerEvent<HTMLDivElement>) => void;
  onPointerMove: (event: PointerEvent<HTMLDivElement>) => void;
  onFinishDrag: () => void;
  onDoubleClick: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
}) {
  if (!bounds.canResize) {
    return <div aria-hidden className={cn(splitWide, "h-px w-full shrink-0 bg-border")} />;
  }
  const pct = (px: number) =>
    bounds.availableHeight > 0 ? Math.round((px / bounds.availableHeight) * 100) : 0;
  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      aria-label="Resize files section"
      aria-valuemin={pct(bounds.minFilesPx)}
      aria-valuemax={pct(bounds.maxFilesPx)}
      aria-valuenow={pct(currentFilesPx)}
      tabIndex={0}
      data-dragging={dragging ? "" : undefined}
      className={cn(
        splitWide,
        "group/resize relative z-10 h-px w-full shrink-0 cursor-row-resize touch-none items-center justify-center bg-border select-none",
        "after:absolute after:inset-x-0 after:top-1/2 after:h-4 after:-translate-y-1/2",
        "hover:bg-primary/70 focus-visible:bg-primary focus-visible:outline-none data-dragging:bg-primary",
        "motion-safe:transition-colors",
      )}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onFinishDrag}
      onPointerCancel={onFinishDrag}
      onLostPointerCapture={onFinishDrag}
      onDoubleClick={onDoubleClick}
      onKeyDown={onKeyDown}
    >
      <div className="z-10 flex h-3 w-4 items-center justify-center rounded-xs border bg-border text-foreground/70 transition-colors group-hover/resize:border-primary/50 group-hover/resize:text-foreground group-focus-visible/resize:border-primary group-focus-visible/resize:ring-2 group-focus-visible/resize:ring-ring/50 group-data-dragging/resize:border-primary group-data-dragging/resize:text-foreground">
        <GripHorizontalIcon aria-hidden className="size-2.5" />
      </div>
    </div>
  );
}

const FilesHeading = ({ count, className }: { count: number; className?: string }) => (
  <Tip
    label={
      <>
        Next and previous file{" "}
        <KbdGroup>
          <Kbd>j</Kbd>
          <Kbd>k</Kbd>
        </KbdGroup>
      </>
    }
    className="flex items-center gap-1.5"
  >
    <h2 className={cn("m-0 cursor-default tabular-nums", labelText, className)}>Files · {count}</h2>
  </Tip>
);

function FileRows({
  activeIndex,
  listContentRef,
}: {
  activeIndex: number;
  listContentRef?: RefObject<HTMLUListElement | null>;
}) {
  const { files, viewedKeys, onScrollToHunk } = useReview();
  const repeated = repeatedNameFolders(files.map((file) => file.path));
  return (
    <ul ref={listContentRef} className="m-0 list-none space-y-0.5 p-0">
      {files.map((file, index) => {
        const viewed = areKeysViewed(fileViewedKeys(file), viewedKeys);
        const active = index === activeIndex;
        const folder =
          file.oldPath !== undefined ? `← ${basename(file.oldPath)}` : fileDirname(file.path);
        // A rename subtitle is the old name, not a folder, so it has no folder to highlight.
        const sharedFolder = file.oldPath === undefined ? repeated[index] : undefined;
        const word = relocationWord(file);
        const imgStatus =
          file.kind === "image" && word === undefined ? IMAGE_STATUS[file.status] : undefined;
        return (
          <li key={file.path} className="snap-start">
            <button
              type="button"
              data-file-row={index}
              title={file.path}
              onClick={() => onScrollToHunk(file.firstIndex)}
              aria-current={active ? "true" : undefined}
              className={cn(
                "relative flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                active
                  ? "bg-accent text-foreground before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-primary"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              <FileIcon aria-hidden className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span className="flex min-w-0 items-baseline gap-2">
                  <span
                    className={cn(
                      "flex min-w-0 flex-1 font-mono text-xs leading-5",
                      viewed ? "text-muted-foreground" : "text-foreground",
                    )}
                  >
                    <span className="min-w-0 truncate">{basename(file.path)}</span>
                  </span>
                  {imgStatus !== undefined ? (
                    <span className={cn("shrink-0 text-xs", IMAGE_TONE_CLASS[imgStatus.tone])}>
                      {imgStatus.label}
                    </span>
                  ) : (
                    <span className="flex shrink-0 items-center gap-1.5 text-xs tabular-nums">
                      {word !== undefined ? (
                        <span className="text-muted-foreground">
                          {word}
                          {file.relocation?.similarity !== undefined
                            ? ` ${file.relocation.similarity}%`
                            : null}
                        </span>
                      ) : null}
                      {file.bareChange !== undefined ? (
                        <span className="text-muted-foreground">{file.bareChange}</span>
                      ) : null}
                      {isHeaderOnly(file) ? null : (
                        <DiffStat removed={file.removed} added={file.added} />
                      )}
                    </span>
                  )}
                </span>
                {folder !== undefined ? (
                  <span className="flex min-w-0 font-mono text-xs leading-4 text-muted-foreground">
                    {sharedFolder === undefined ? (
                      <span className="min-w-0 truncate">{folder}</span>
                    ) : (
                      <>
                        <span className="min-w-0 truncate">
                          {folder.slice(0, folder.length - sharedFolder.length + 1)}
                        </span>
                        <span className="shrink-0 font-semibold text-foreground">
                          {sharedFolder.slice(0, -1)}
                        </span>
                      </>
                    )}
                  </span>
                ) : null}
              </span>
              {viewed ? (
                <CheckIcon aria-label="Viewed" className="mt-1 size-3.5 shrink-0 text-primary" />
              ) : null}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Scrolls only the list, never the page or the sticky column around it. */
function useActiveRowInView(
  listRef: RefObject<HTMLElement | null>,
  activeIndex: number,
  collapsed = false,
) {
  useEffect(() => {
    const list = listRef.current;
    if (list === null) return;
    const rows = [...list.querySelectorAll("[data-file-row]")];
    const row = rows[activeIndex];
    if (row !== undefined) {
      list.scrollTop += scrollDeltaToShow(
        list.getBoundingClientRect(),
        row.getBoundingClientRect(),
        rows.map((item) => item.getBoundingClientRect().top),
      );
    }
  }, [activeIndex, collapsed, listRef]);
}
