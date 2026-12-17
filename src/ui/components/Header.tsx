import { useEffect, useState } from "react";
import {
  ArrowRightIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  RotateCwIcon,
  WrapTextIcon,
} from "lucide-react";
import { padIndex } from "../../schema/types.ts";
import { shortSha } from "../api.ts";
import { Button } from "@/components/ui/button.tsx";
import { Segmented, SegmentedItem } from "@/components/ui/segmented.tsx";
import { Separator } from "@/components/ui/separator.tsx";
import { Toggle } from "@/components/ui/toggle.tsx";
import { Tip } from "@/components/ui/tooltip.tsx";
import { copyText } from "../lib/copy-text.ts";
import { groupOrderIndex, groupParts } from "../lib/parts.ts";
import { useReview } from "../lib/review-ctx.tsx";
import { reviewRef } from "../lib/review-ref.ts";
import {
  neighborSelection,
  selectionCaption,
  selectionNavLabel,
  type Selection,
} from "../lib/selection.ts";
import { cn } from "../lib/utils.ts";
import { readingStatus, reviewReadingPaths } from "../lib/viewed-files.ts";
import { waitCopy } from "../lib/wait.ts";
import { DisplayMenu, ThemeButton } from "./DisplayMenu.tsx";
import { HintWithKey } from "./Kicker.tsx";
import { Logo } from "./Logo.tsx";
import { ProgressBar } from "./ReadingMark.tsx";
import { WaitMark } from "./WaitMark.tsx";
import { CommentsSheet } from "./YourComments.tsx";

// The header loses words as the window narrows, so its controls never overlap.
const WIDE_ONLY = "max-[1440px]:sr-only";
const NARROW_HIDDEN = "max-[1100px]:sr-only";

export function Header() {
  const {
    meta,
    selection,
    wrap,
    split,
    inspector,
    sidebarOpen,
    onSidebar,
    onWrap,
    onSetSplit,
    onRefresh,
    viewedPaths,
    busy,
  } = useReview();
  const sidebarText = sidebarOpen ? "Hide the sidebar" : "Show the sidebar";
  // The inspector shows one file, so the diff layout does not apply.
  const showDiffControls =
    inspector === null &&
    selection !== null &&
    selection.kind !== "overview" &&
    selection.kind !== "changes";
  const progress = readingStatus(reviewReadingPaths(meta), viewedPaths);
  // Short SHAs on both sides, so the range has one fixed shape. Ref names stay in the tooltip.
  const base = {
    ...reviewRef(meta.resolved.baseRef, meta.resolved.baseSha),
    display: shortSha(meta.resolved.baseSha),
  };
  const head = {
    ...reviewRef(meta.resolved.headRef, meta.resolved.headSha),
    display: shortSha(meta.resolved.headSha),
  };

  return (
    <header className="relative flex h-14 shrink-0 items-center gap-4 border-b border-border bg-card pr-5 pl-3">
      <div className="flex shrink-0 items-center gap-4 min-[1440px]:min-w-0 min-[1440px]:flex-1">
        <Tip label={<HintWithKey text={sidebarText} shortcut="b" />}>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={sidebarText}
            aria-expanded={sidebarOpen}
            aria-keyshortcuts="b"
            onClick={onSidebar}
            className="text-muted-foreground hover:text-foreground [&_svg]:size-4"
          >
            {sidebarOpen ? <PanelLeftCloseIcon /> : <PanelLeftOpenIcon />}
          </Button>
        </Tip>
        <Logo className="-ml-2" wordClassName={NARROW_HIDDEN} />
        <Separator orientation="vertical" className="h-5" />
        <div className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <span className={NARROW_HIDDEN}>base</span>
            <CopyRef {...base} />
          </span>
          <Tip
            className="max-w-[min(24rem,calc(100vw-2rem))]"
            label={
              <>
                <span className="block">Changes in head since base</span>
                <span className="mt-1 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
                  <span className="text-background/70">Base</span>
                  <span className="truncate font-mono">{base.tooltip}</span>
                  <span className="text-background/70">Head</span>
                  <span className="truncate font-mono">{head.tooltip}</span>
                </span>
              </>
            }
          >
            <span role="img" aria-label="to" className="shrink-0 cursor-default">
              <ArrowRightIcon aria-hidden className="size-3.5" />
            </span>
          </Tip>
          <span className="flex items-center gap-1">
            <span className={NARROW_HIDDEN}>head</span>
            <CopyRef {...head} />
          </span>
        </div>
      </div>
      <GroupNav position className="ml-1 min-[1440px]:ml-0" />
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <NextTitle />
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {progress && progress.viewed > 0 ? (
            <Tip label="Files you marked as viewed in this review">
              <div
                role="status"
                aria-label={`${progress.filesLabel} in this review`}
                className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground tabular-nums"
              >
                <ProgressBar
                  value={progress.viewed / progress.total}
                  done={progress.left === 0}
                  className="w-16 bg-border max-[1100px]:hidden"
                />
                <span aria-hidden className="max-[1440px]:hidden">
                  {progress.filesLabel}
                </span>
                <span aria-hidden className="min-[1440px]:hidden">
                  {progress.viewed}/{progress.total}
                </span>
              </div>
            </Tip>
          ) : null}
          {showDiffControls ? (
            <>
              <Tip label={<HintWithKey text="Wrap long lines" shortcut="w" />}>
                <Toggle
                  pressed={wrap}
                  onPressedChange={onWrap}
                  className="gap-1.5 px-2.5 text-muted-foreground hover:bg-accent hover:text-foreground aria-pressed:text-foreground [&_svg:not([class*='size-'])]:size-3.5"
                >
                  <WrapTextIcon />
                  Wrap
                </Toggle>
              </Tip>
              <Segmented label="Diff layout">
                <SegmentedItem
                  active={!split}
                  onClick={() => onSetSplit(false)}
                  hint={<HintWithKey text="Show base and head in one column" shortcut="s" />}
                >
                  Unified
                </SegmentedItem>
                <SegmentedItem
                  active={split}
                  onClick={() => onSetSplit(true)}
                  hint={<HintWithKey text="Show base and head side by side" shortcut="s" />}
                >
                  Split
                </SegmentedItem>
              </Segmented>
            </>
          ) : null}
          <CommentsSheet />
          <DisplayMenu labelClassName={WIDE_ONLY} />
          <ThemeButton />
          {busy ? <WaitMark layout="inline" label={waitCopy.review} /> : null}
          <Tip
            label={
              <HintWithKey
                text={busy ? waitCopy.review : "Read the review and git again"}
                shortcut="r"
              />
            }
          >
            <Button
              size="sm"
              variant="ghost"
              onClick={onRefresh}
              aria-busy={busy}
              className="text-muted-foreground hover:text-foreground [&_svg]:size-3.5"
            >
              <RotateCwIcon />
              <span className={WIDE_ONLY}>Refresh</span>
            </Button>
          </Tip>
        </div>
      </div>
    </header>
  );
}

function CopyRef(props: { display: string; copy: string; tooltip: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(id);
  }, [copied]);
  return (
    <Tip
      className="max-w-[min(24rem,calc(100vw-2rem))]"
      label={
        <>
          <span className="font-mono">{props.tooltip}</span>
          <span className="block text-background/70">Click to copy</span>
        </>
      }
    >
      <button
        type="button"
        className="-mx-0.5 cursor-pointer rounded-sm px-0.5 py-0.5 font-mono text-[13px] text-foreground transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
        aria-label={`Copy ${props.copy}`}
        aria-live="polite"
        onClick={() => {
          setCopied(true);
          void copyText(props.copy).catch((cause: unknown) => {
            setCopied(false);
            console.error(cause);
          });
        }}
      >
        {copied ? <span className="font-sans text-xs">Copied</span> : props.display}
      </button>
    </Tip>
  );
}

export function GroupNav({
  position,
  className,
  buttonClassName,
}: {
  position?: boolean;
  className?: string;
  buttonClassName?: string;
}) {
  const { meta, selection, onSelect } = useReview();
  if (meta.groups.length === 0) return null;
  const renderDirectionButton = (direction: "prev" | "next", target: Selection | undefined) => {
    const name = direction === "prev" ? "Previous" : "Next";
    const shortcut = direction === "prev" ? "[" : "]";
    const hint = target ? `${name}: ${selectionNavLabel(meta, target)}` : name;
    const button = (
      <Button
        type="button"
        size="icon-sm"
        variant="ghost"
        disabled={!target}
        aria-label={hint}
        aria-keyshortcuts={shortcut}
        className={cn("text-muted-foreground hover:text-foreground", buttonClassName)}
        data-group-nav={direction}
        onClick={() => {
          if (target) onSelect(target);
        }}
      >
        {direction === "prev" ? <ChevronLeftIcon /> : <ChevronRightIcon />}
      </Button>
    );
    return target ? (
      <Tip label={<HintWithKey text={hint} shortcut={shortcut} />}>{button}</Tip>
    ) : (
      button
    );
  };
  return (
    <nav
      aria-label="Previous and next group"
      className={cn("flex shrink-0 items-center gap-0.5", className)}
    >
      {renderDirectionButton("prev", neighborSelection(meta, selection, -1))}
      {position ? <GroupPosition className="min-w-[7.5rem] px-1 text-center" /> : null}
      {renderDirectionButton("next", neighborSelection(meta, selection, 1))}
    </nav>
  );
}

function NextTitle() {
  const { meta, selection } = useReview();
  const next = neighborSelection(meta, selection, 1);
  return next ? (
    <span
      aria-hidden
      className="-ml-2 hidden max-w-56 truncate text-xs text-muted-foreground min-[1280px]:block"
    >
      {selectionCaption(meta, next).title}
    </span>
  ) : null;
}

export function GroupPosition({ className }: { className?: string }) {
  const { meta, selection } = useReview();
  if (selection?.kind === "group") {
    const index = groupOrderIndex(groupParts(meta.groups), selection.id);
    if (index > 0) {
      return (
        <span
          className={cn(
            "text-[13px] whitespace-nowrap text-muted-foreground tabular-nums",
            className,
          )}
        >
          Group <span className="font-medium text-foreground">{padIndex(index)}</span> of{" "}
          {padIndex(meta.groups.length)}
        </span>
      );
    }
  }
  return (
    <span className={cn("text-[13px] font-medium whitespace-nowrap text-foreground", className)}>
      {selectionCaption(meta, selection).title}
    </span>
  );
}
