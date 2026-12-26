import type { ReactNode } from "react";
import { CheckIcon } from "lucide-react";
import { Progress } from "@/components/ui/progress.tsx";
import { cn } from "@/lib/utils.ts";
import { readingStatus, type ReadingFile } from "../lib/viewed-files.ts";

export function ReadingMark({
  files,
  viewed,
  noun,
  className,
}: {
  files: readonly ReadingFile[];
  viewed: ReadonlySet<string>;
  /** Use the noun when the mark stands alone. Rows stay short and stay empty until the reader starts. */
  noun?: boolean;
  className?: string;
}) {
  const status = readingStatus(files, viewed);
  if (status === null || (!noun && status.viewed === 0)) return null;
  const done = status.left === 0;
  let text: ReactNode;
  if (noun) {
    text = status.filesLabel;
  } else if (done) {
    text = <span className="sr-only">{status.label}</span>;
  } else {
    text = status.label;
  }
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 text-xs tabular-nums text-muted-foreground",
        className,
      )}
      title={noun ? undefined : status.filesLabel}
    >
      {done ? <CheckIcon aria-hidden className="size-3.5 text-add" /> : null}
      {text}
    </span>
  );
}

/** A thin meter for files viewed. The text next to it, or its parent's label, says what it counts. */
export function ProgressBar({
  value,
  done,
  className,
}: {
  value: number;
  done: boolean;
  className?: string;
}) {
  return (
    <Progress
      aria-hidden
      value={Math.min(1, Math.max(0, value)) * 100}
      className={cn("h-1 bg-muted", done && "[&_[data-slot=progress-indicator]]:bg-add", className)}
    />
  );
}
