import { useEffect, useMemo, useRef } from "react";
import { ArrowRightIcon } from "lucide-react";
import { REVIEW_BUCKETS } from "../../api/types.ts";
import { letterNotes } from "../lib/focus.ts";
import { prefersReducedMotion } from "../lib/motion.ts";
import { useNarrow } from "../lib/narrow.ts";
import { useReview } from "../lib/review-ctx.tsx";
import { useScrollEdges } from "../lib/scroll-edges.ts";
import { sameSelection, selectionNavLabel, selectionStack } from "../lib/selection.ts";
import { cn } from "../lib/utils.ts";
import { waitCopy } from "../lib/wait.ts";
import { FileList, FileRail, FileStrip } from "./FileNav.tsx";
import { Brief, GroupBrief } from "./GroupBrief.tsx";
import { HashLink } from "./HashLink.tsx";
import { HunkView } from "./HunkView.tsx";
import {
  briefProse,
  briefRail,
  contentColumn,
  metaText,
  scrollFade,
  splitAside,
  splitAsideHeight,
  splitMain,
  splitRoot,
  splitRow,
  splitWide,
  stackedNoFade,
} from "./Kicker.tsx";
import { WaitMark } from "./WaitMark.tsx";

export function Group() {
  const {
    meta,
    selection,
    selectedGroup: group,
    strandColor,
    hunksLoading: loading,
    hunkError,
    files,
    activeHunk,
    focusCommentId,
    onSelect,
  } = useReview();
  const listed = meta.document.groups.find((item) => item.id === group?.id);
  const notes = useMemo(() => letterNotes(listed?.notes ?? []), [listed]);
  const narrow = useNarrow();
  const asideColRef = useRef<HTMLDivElement>(null);
  const briefRef = useRef<HTMLDivElement>(null);
  const briefContentRef = useRef<HTMLDivElement>(null);
  useScrollEdges(briefRef);

  useEffect(() => {
    if (focusCommentId === undefined || loading) return;
    let frames = 0;
    const tick = (): void => {
      const el = document.querySelector(`[data-source-id="${CSS.escape(focusCommentId)}"]`);
      if (el instanceof HTMLElement) {
        el.scrollIntoView({
          block: "center",
          behavior: prefersReducedMotion() ? "instant" : "smooth",
        });
        return;
      }
      if (++frames < 90) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, [loading, focusCommentId, files]);

  const stack = selectionStack(meta);
  const currentIndex = stack.findIndex((item) => sameSelection(item, selection));
  const next = (currentIndex >= 0 ? stack[currentIndex + 1] : undefined) ?? {
    kind: "overview" as const,
  };
  const multi = files.length > 1;
  const fileNodes = files.map((file) => (
    <HunkView
      key={file.path}
      file={file}
      active={
        multi && activeHunk >= file.firstIndex && activeHunk < file.firstIndex + file.hunkCount
      }
      focus={listed?.focus}
      notes={notes}
      fileNote={listed?.fileNotes?.[file.path]}
    />
  ));
  const FileWrap = narrow ? FileStrip : FileRail;

  return (
    <div className={splitRoot}>
      <div className={splitRow}>
        <aside
          className={cn(
            splitAside(),
            "mb-2 flex items-stretch gap-3 min-[800px]:mb-3 min-[800px]:gap-4 @min-[60rem]/review:mb-0 @min-[60rem]/review:overflow-hidden",
          )}
        >
          <span
            className={cn(
              briefRail,
              "[[data-motion=group]_&]:[view-transition-name:review-strand]",
            )}
            style={{ backgroundColor: strandColor ?? "var(--muted-foreground)" }}
            aria-hidden
          />
          <div
            ref={asideColRef}
            className={cn(
              splitAsideHeight,
              "flex min-w-0 flex-1 flex-col [[data-motion=group]_&]:[view-transition-name:review-copy]",
            )}
          >
            <div
              ref={briefRef}
              className={cn(
                "min-h-0 overflow-y-auto overscroll-contain [scrollbar-width:thin]",
                scrollFade,
                stackedNoFade,
              )}
            >
              <div ref={briefContentRef} className="flow-root">
                <GroupAsideBrief group={group} selectionKind={selection?.kind} />
              </div>
            </div>
            {!loading && multi && !narrow ? (
              <FileList
                className={cn(splitWide, "pt-4")}
                asideColRef={asideColRef}
                briefRef={briefRef}
                briefContentRef={briefContentRef}
              />
            ) : null}
          </div>
        </aside>
        <div className={splitMain}>
          {hunkError !== null ? (
            <p className="mt-4 text-warn @min-[60rem]/review:mt-0">{hunkError}</p>
          ) : null}
          {loading ? (
            <article className="mt-8 overflow-hidden rounded-lg border border-border bg-card @min-[60rem]/review:mt-0">
              <WaitMark label={waitCopy.group} />
            </article>
          ) : null}
          {!loading && files.length === 0 && hunkError === null ? (
            <p className="mt-8 text-muted-foreground @min-[60rem]/review:mt-0">
              No hunks in this group.
            </p>
          ) : null}
          {!loading && files.length > 0 ? (
            <div className="mt-4 flex flex-col gap-3 @min-[60rem]/review:mt-0">
              {multi ? <FileWrap>{fileNodes}</FileWrap> : fileNodes}
            </div>
          ) : null}
          {!loading ? (
            <nav
              aria-label="Next page"
              className={cn(
                contentColumn,
                "mt-8 border-t border-border pt-4 @min-[60rem]/review:max-w-none",
              )}
            >
              <HashLink
                selection={next}
                onSelect={onSelect}
                className="group/next -mx-2 flex items-center gap-3 rounded-md px-2 py-2 transition-colors hover:bg-accent"
              >
                <span className={cn(metaText, "shrink-0")}>
                  {next.kind === "overview" ? "Back to" : "Next"}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
                  {selectionNavLabel(meta, next)}
                </span>
                <ArrowRightIcon
                  aria-hidden
                  className="size-4 shrink-0 text-muted-foreground transition-transform group-hover/next:translate-x-0.5 group-hover/next:text-foreground"
                />
              </HashLink>
            </nav>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function GroupAsideBrief({
  group,
  selectionKind,
}: {
  group: ReturnType<typeof useReview>["selectedGroup"];
  selectionKind: string | undefined;
}) {
  if (group !== null) {
    return <GroupBrief key={group.id} group={group} />;
  }
  if (selectionKind === REVIEW_BUCKETS.lockfiles) {
    return (
      <Brief title="Lockfiles">
        <p className={briefProse}>A package manager writes these files.</p>
      </Brief>
    );
  }
  return (
    <Brief title="Unassigned">
      <p className={briefProse}>No group in the review covers these hunks.</p>
    </Brief>
  );
}
