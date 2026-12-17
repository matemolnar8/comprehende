import type { ReactNode } from "react";
import {
  ArrowUpRightIcon,
  ChevronsUpDownIcon,
  MessageSquareIcon,
  PinIcon,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge.tsx";
import type { HunkFocus, LetteredNote, LineSpan } from "../lib/focus.ts";
import type { FileComment } from "../lib/source-display.ts";
import { cn } from "../lib/utils.ts";
import { InlineMd } from "./InlineMd.tsx";
import { useTextComments } from "./YourComments.tsx";

const spanLabel = ({ from, to }: LineSpan) =>
  from === to ? `Line ${from}` : `Lines ${from}–${to}`;

/** A note's letter chip, on its pin and where a gap row names a note it hides. */
export const NoteLetter = ({ letter }: { letter: string }) => (
  <Badge
    variant="ref"
    size="sm"
    aria-hidden
    className="h-4 min-w-4 rounded-[4px] px-1 font-semibold uppercase"
  >
    {letter}
  </Badge>
);

/** "Agent note [A]", "PR comment · reviewer". */
export const PinKicker = ({
  kind,
  who,
  children,
}: {
  kind: string;
  who?: string;
  children?: ReactNode;
}) => (
  <>
    <span className="font-semibold text-foreground/75">{kind}</span>
    {who !== undefined ? (
      <>
        <span aria-hidden> · </span>
        <span>{who}</span>
      </>
    ) : null}
    {children}
  </>
);

/**
 * The row an agent note and a PR comment share inside a diff. It sits on the canvas with one left
 * rule, so the code stays the loudest thing in the card. The rule says who spoke.
 */
export const PinCard = ({
  icon: Icon,
  tone,
  kicker,
  children,
  className,
  label,
  action,
}: {
  tone: "agent" | "person";
  icon: LucideIcon;
  kicker: ReactNode;
  children: ReactNode;
  className?: string;
  label?: string;
  action?: ReactNode;
}) => (
  <aside
    aria-label={label}
    className={cn(
      "border-l-2 py-1 pr-3 pl-1.5 font-sans text-[13px] leading-relaxed text-foreground min-[800px]:pl-3",
      tone === "agent" ? "border-primary" : "border-foreground/45",
      className,
    )}
  >
    <p className="flex items-center gap-1.5 text-xs leading-5 text-muted-foreground">
      <Icon
        aria-hidden
        className={cn(
          "size-3.5 shrink-0",
          tone === "agent" ? "text-primary" : "text-foreground/70",
        )}
      />
      <span className="min-w-0 truncate">{kicker}</span>
      {action !== undefined ? <span className="ml-auto shrink-0">{action}</span> : null}
    </p>
    <div className="space-y-1.5">{children}</div>
  </aside>
);

export const NotePin = ({ notes }: { notes: readonly LetteredNote[] }) => (
  <div className="flex flex-col gap-1 py-1">
    {notes.map((note) => (
      <NoteCard key={note.letter} note={note} />
    ))}
  </div>
);

function NoteCard({ note }: { note: LetteredNote }) {
  const at = `${note.path}:${note.line}${note.side === "old" ? " (base)" : ""}`;
  const comments = useTextComments({
    kind: "text",
    key: `note:${note.path}:${note.side}:${note.line}`,
    label: `Agent note ${note.letter} on ${at}`,
    quote: note.body,
  });
  return (
    <div>
      <PinCard
        tone="agent"
        label={`Agent note ${note.letter}`}
        icon={PinIcon}
        kicker={
          <PinKicker kind="Agent note">
            {" "}
            <NoteLetter letter={note.letter} />
          </PinKicker>
        }
        action={comments.button}
      >
        <p>
          <InlineMd text={note.body} />
        </p>
      </PinCard>
      {comments.thread}
    </div>
  );
}

export const CommentBody = ({ body }: { body: string | undefined }) =>
  (body ?? "")
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map((text, index) => (
      <p key={index}>
        <InlineMd text={text} />
      </p>
    ));

export const CommentPin = ({
  comments,
  focusId,
}: {
  comments: readonly FileComment[];
  focusId?: string;
}) => (
  <div className="flex flex-col gap-1 py-1">
    {comments.map((comment) => (
      <div key={comment.id} data-source-id={comment.id}>
        <PinCard
          tone="person"
          label={comment.author === undefined ? "PR comment" : `PR comment by ${comment.author}`}
          icon={MessageSquareIcon}
          kicker={
            <PinKicker kind="PR comment" who={comment.author}>
              {comment.stale ? (
                <span className="text-warn"> · Pin does not match live git.</span>
              ) : null}
            </PinKicker>
          }
          action={
            comment.url ? (
              <a
                className="inline-flex items-center gap-0.5 rounded-sm text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                href={comment.url}
                target="_blank"
                rel="noreferrer"
                aria-label="Open comment"
              >
                <ArrowUpRightIcon className="size-3.5" />
              </a>
            ) : undefined
          }
          className={cn(
            comment.stale && "border-warn",
            focusId === comment.id && "rounded-r-md ring-2 ring-ring/60",
          )}
        >
          <CommentBody body={comment.body} />
        </PinCard>
      </div>
    ))}
  </div>
);

/** The agent's reason to read a hunk's focus ranges, above that hunk. */
export const FocusBar = ({
  focus,
  whole,
  onToggle,
}: {
  focus: HunkFocus;
  whole: boolean;
  onToggle: () => void;
}) => (
  <div className="flex items-start gap-3 border-l-2 border-primary bg-[var(--diff-canvas)] px-3 py-1.5">
    <ul className="min-w-0 flex-1 space-y-1.5">
      {focus.ranges.map((range) => {
        const lines = spanLabel({ from: range.start, to: range.end });
        return (
          <li key={`${range.side}:${range.start}`}>
            <p className="text-xs leading-5 text-muted-foreground tabular-nums">
              <span className="font-semibold text-foreground/75">Agent focus</span>
              {" · "}
              {range.side === "old" ? `Old ${lines.toLowerCase()}` : lines}
            </p>
            <p className="text-sm leading-snug text-foreground">
              <InlineMd text={range.caption} />
            </p>
          </li>
        );
      })}
    </ul>
    <button
      type="button"
      aria-expanded={whole}
      className="shrink-0 rounded-sm text-xs leading-5 font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      onClick={onToggle}
    >
      {whole ? "Show focus only" : "Show whole hunk"}
    </button>
  </div>
);

/** Lines of a cut hunk that the focus leaves out. It opens only its own lines. */
export function HiddenLines({
  count,
  notes,
  onShow,
}: {
  count: number;
  notes: readonly LetteredNote[];
  onShow: () => void;
}) {
  const show = `Show ${count} more ${count === 1 ? "line" : "lines"}`;
  const noteWord = notes.length === 1 ? "Note" : "Notes";
  const where = notes.length === 1 ? "is in these lines" : "are in these lines";
  return (
    <button
      type="button"
      aria-label={
        notes.length
          ? `${show}. ${noteWord} ${notes.map((note) => note.letter).join(", ")} ${where}`
          : undefined
      }
      className="flex min-h-7 w-full items-center gap-1.5 bg-[var(--diff-canvas)] px-3 py-1 text-left text-xs leading-5 tabular-nums text-muted-foreground transition-colors hover:bg-accent/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      onClick={onShow}
    >
      <ChevronsUpDownIcon aria-hidden className="size-3.5 shrink-0 text-primary" />
      <span className="shrink-0 font-medium text-primary">{show}</span>
      {notes.length ? (
        <>
          <span aria-hidden>·</span>
          <span className="inline-flex min-w-0 items-center gap-1">
            {noteWord}
            {notes.map((note) => (
              <NoteLetter key={note.letter} letter={note.letter} />
            ))}
            {where}
          </span>
        </>
      ) : null}
    </button>
  );
}

/** Lines between two hunks that no hunk holds. Live git has them; the diff does not. */
export const HunkGap = ({ lines }: { lines: LineSpan }) => (
  <p className="border-y border-dashed border-border bg-[var(--diff-canvas)] px-3 py-0.5 text-center text-xs leading-5 tabular-nums text-muted-foreground">
    {spanLabel(lines)} unchanged
  </p>
);
