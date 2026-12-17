import { CheckIcon, MinusIcon } from "lucide-react";
import { Kbd } from "@/components/ui/kbd.tsx";
import { Tip } from "@/components/ui/tooltip.tsx";
import { cn } from "@/lib/utils.ts";
import { readingStatus } from "../lib/viewed-files.ts";

export function ViewedToggle({
  viewed,
  onChange,
}: {
  viewed: boolean;
  onChange: (viewed: boolean) => void;
}) {
  return (
    <Tip
      label={
        <>
          {viewed ? "Mark as not viewed" : "Mark as viewed"} <Kbd>v</Kbd>
        </>
      }
      className="flex items-center gap-2"
    >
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
    </Tip>
  );
}

export function GroupViewedToggle({
  paths,
  viewedPaths,
  groupTitle,
  onChange,
  compact = false,
}: {
  paths: readonly string[];
  viewedPaths: ReadonlySet<string>;
  groupTitle: string;
  onChange: (paths: readonly string[], viewed: boolean) => void;
  compact?: boolean;
}) {
  const status = readingStatus(paths, viewedPaths);
  if (status === null) return null;
  const allViewed = status.left === 0;
  const someViewed = status.viewed > 0 && !allViewed;
  const label = groupViewedLabel(compact, allViewed);
  let checkedState: boolean | "mixed" = false;
  if (allViewed) checkedState = true;
  else if (someViewed) checkedState = "mixed";
  const iconSize = compact ? "size-2.5" : "size-3";
  const fileWord = status.total === 1 ? "file" : "files";

  return (
    <Tip
      label={`Mark all ${status.total} ${fileWord} in this group as ${allViewed ? "not viewed" : "viewed"}`}
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={checkedState}
        aria-label={`Mark ${groupTitle} as ${allViewed ? "not viewed" : "viewed"}`}
        onClick={() => onChange(paths, !allViewed)}
        className={cn(
          "group/gv relative z-10 inline-flex shrink-0 items-center border-0 bg-transparent p-0 text-xs font-medium outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/50 max-[799px]:min-h-11",
          compact ? "h-5" : "-ml-2 h-8 max-[799px]:-my-1.5",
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
            {allViewed ? <CheckIcon className={iconSize} strokeWidth={3} /> : null}
            {someViewed ? <MinusIcon className={iconSize} strokeWidth={3} /> : null}
          </span>
          <span>{label}</span>
          {!compact && someViewed ? (
            <span className="tabular-nums text-muted-foreground">
              · {status.viewed}/{status.total}
            </span>
          ) : null}
        </span>
      </button>
    </Tip>
  );
}

function groupViewedLabel(compact: boolean, allViewed: boolean): string {
  if (compact) return allViewed ? "Viewed" : "Mark viewed";
  return allViewed ? "Group viewed" : "Mark group viewed";
}
