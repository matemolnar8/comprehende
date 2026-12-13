import { CheckIcon, MinusIcon } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip.tsx";
import { cn } from "@/lib/utils.ts";
import { readingStatus } from "../lib/reading-progress.ts";
import { Kbd } from "./Kbd.tsx";

/** The one Viewed control per file. The word stays at every width, so touch readers know what it does. */
export function ViewedToggle(props: { viewed: boolean; onChange: (viewed: boolean) => void }) {
  const { viewed, onChange } = props;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          role="checkbox"
          aria-checked={viewed}
          onClick={() => onChange(!viewed)}
          className={cn(
            "-my-1 flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs font-medium outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/50",
            viewed ? "text-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          <span
            aria-hidden
            className={cn(
              "flex size-4 shrink-0 items-center justify-center rounded-[4px] border transition-colors duration-[var(--motion)]",
              viewed ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card",
            )}
          >
            {viewed ? <CheckIcon className="size-3" strokeWidth={3} /> : null}
          </span>
          Viewed
        </button>
      </TooltipTrigger>
      <TooltipContent className="flex items-center gap-2">
        {viewed ? "Mark as not viewed" : "Mark as viewed"}
        <Kbd>v</Kbd>
      </TooltipContent>
    </Tooltip>
  );
}

/**
 * One-click group viewed toggle for Group headers and skippable (mechanical/mirror) Overview rows.
 * Shares ViewedToggle's checkbox chrome and preserves a 44px tap target on narrow touch screens.
 */
export function GroupViewedToggle(props: {
  paths: readonly string[];
  viewedPaths: ReadonlySet<string>;
  groupTitle: string;
  onChange: (paths: readonly string[], viewed: boolean) => void;
  /** Compact inline form for skippable rows on Overview. */
  compact?: boolean;
}) {
  const { paths, viewedPaths, groupTitle, onChange, compact = false } = props;
  const status = readingStatus(paths, viewedPaths);
  if (status === null) {
    return null;
  }
  const allViewed = status.left === 0;
  const someViewed = status.viewed > 0 && !allViewed;
  const label = compact
    ? allViewed
      ? "Viewed"
      : "Mark viewed"
    : allViewed
      ? "Group viewed"
      : "Mark group viewed";
  const ariaLabel = allViewed ? `Mark ${groupTitle} as not viewed` : `Mark ${groupTitle} as viewed`;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          role="checkbox"
          aria-checked={allViewed ? true : someViewed ? "mixed" : false}
          aria-label={ariaLabel}
          onClick={() => onChange(paths, !allViewed)}
          className={cn(
            "group/gv inline-flex shrink-0 items-center border-0 bg-transparent p-0 text-xs font-medium outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/50 max-[799px]:min-h-11",
            compact ? "h-5 max-[799px]:-my-3" : "-ml-2 h-8 max-[799px]:-my-1.5",
            allViewed ? "text-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md transition-colors duration-[var(--motion)] ease-[var(--motion-ease)]",
              compact ? "px-1.5 py-0.5" : "px-2 py-1",
              !allViewed && "group-hover/gv:bg-accent/60",
            )}
          >
            <span
              aria-hidden
              className={cn(
                "flex shrink-0 items-center justify-center rounded-[4px] border transition-colors duration-[var(--motion)]",
                compact ? "size-3.5" : "size-4",
                allViewed || someViewed
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-input bg-card",
              )}
            >
              {allViewed ? (
                <CheckIcon className={compact ? "size-2.5" : "size-3"} strokeWidth={3} />
              ) : someViewed ? (
                <MinusIcon className={compact ? "size-2.5" : "size-3"} strokeWidth={3} />
              ) : null}
            </span>
            <span>{label}</span>
            {!compact && someViewed ? (
              <span className="tabular-nums text-muted-foreground">
                · {status.viewed}/{status.total}
              </span>
            ) : null}
          </span>
        </button>
      </TooltipTrigger>
      <TooltipContent>
        {allViewed
          ? `Mark all ${status.total} ${status.total === 1 ? "file" : "files"} in this group as not viewed`
          : `Mark all ${status.total} ${status.total === 1 ? "file" : "files"} in this group as viewed`}
      </TooltipContent>
    </Tooltip>
  );
}
