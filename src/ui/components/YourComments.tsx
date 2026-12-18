import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import {
  BoldIcon,
  CodeIcon,
  LinkIcon,
  MessageSquarePlusIcon,
  MessageSquareTextIcon,
  PencilIcon,
  Trash2Icon,
  UserPenIcon,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Collapsible, CollapsibleContent } from "@/components/ui/collapsible.tsx";
import { Kbd, KbdGroup } from "@/components/ui/kbd.tsx";
import { Segmented, SegmentedItem } from "@/components/ui/segmented.tsx";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { Tip } from "@/components/ui/tooltip.tsx";
import { cn } from "@/lib/utils.ts";
import {
  commentLabel,
  commentsPrompt,
  lineRangeLabel,
  readStoredCommentsPromptMode,
  useReviewComments,
  writeStoredCommentsPromptMode,
  type CommentsPromptMode,
  type CommentTarget,
  type ReviewComment,
  type TextTarget,
} from "../lib/review-comments.ts";
import { useReview } from "../lib/review-ctx.tsx";
import { AskAgent } from "./AskAgent.tsx";
import { DisclosureToggle, labelText } from "./Kicker.tsx";
import { CommentBody, PinCard, PinKicker } from "./NotePin.tsx";

const MARKS = [
  ["Bold", BoldIcon, "**", "**"],
  ["Code", CodeIcon, "`", "`"],
  ["Link", LinkIcon, "[", "](url)"],
] as const;
const IS_APPLE = /Mac|iPhone|iPad/.test(navigator.userAgent);

/** A small Markdown box: write or preview, three marks, Ctrl or Cmd + Enter saves, Escape cancels. */
export function CommentComposer({
  initial,
  value,
  onValueChange,
  targetLabel,
  onSave,
  onCancel,
}: {
  initial?: string;
  /** Controlled draft body, preserving text if the composer moves to a new anchor (e.g. Shift+click range). */
  value?: string;
  onValueChange?: (body: string) => void;
  /** Optional source location shown in the header when no line gutter is visible beside the box. */
  targetLabel?: string;
  onSave: (body: string) => void;
  onCancel: () => void;
}) {
  const [localBody, setLocalBody] = useState(initial ?? "");
  const body = value ?? localBody;
  const setBody = (next: string) => {
    if (onValueChange !== undefined) onValueChange(next);
    else setLocalBody(next);
  };
  const [preview, setPreview] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);

  // Focus again a frame later: a diff moves its annotation rows after they mount, and a moved node
  // loses focus. The first focus keeps the keys typed before that frame.
  useEffect(() => {
    area.current?.focus();
    const id = requestAnimationFrame(() => {
      if (area.current !== null && document.activeElement !== area.current) area.current.focus();
    });
    return () => cancelAnimationFrame(id);
  }, [preview]);

  const empty = body.trim() === "";
  const save = () => {
    if (!empty) onSave(body.trim());
  };
  const mark = (before: string, after: string) => {
    const node = area.current;
    if (!node) return;
    const { selectionStart: start, selectionEnd: end } = node;
    setBody(`${body.slice(0, start)}${before}${body.slice(start, end)}${after}${body.slice(end)}`);
    requestAnimationFrame(() => {
      node.focus();
      node.setSelectionRange(start + before.length, end + before.length);
    });
  };
  // On the whole box, so the keys also work in Preview, where the textarea is gone.
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      save();
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onCancel();
    }
  };

  return (
    <div
      data-composer
      onKeyDown={onKeyDown}
      className="my-1 rounded-md border border-border bg-card font-sans text-[13px] leading-relaxed text-foreground shadow-xs"
    >
      <div className="flex items-center gap-1 border-b border-border px-1.5 py-1">
        <Segmented label="Comment view" size="sm">
          <SegmentedItem active={!preview} onClick={() => setPreview(false)}>
            Write
          </SegmentedItem>
          <SegmentedItem active={preview} onClick={() => setPreview(true)}>
            Preview
          </SegmentedItem>
        </Segmented>
        {targetLabel !== undefined ? (
          <span className="min-w-0 truncate px-1 font-mono text-[11px] text-muted-foreground tabular-nums">
            {targetLabel}
          </span>
        ) : null}
        <span className="ml-auto flex shrink-0">
          {MARKS.map(([label, Icon, before, after]) => (
            <Button
              key={label}
              type="button"
              size="icon-sm"
              variant="ghost"
              className="size-7 text-muted-foreground"
              aria-label={label}
              disabled={preview}
              onClick={() => mark(before, after)}
            >
              <Icon className="size-3.5" />
            </Button>
          ))}
        </span>
      </div>
      {preview ? (
        <div className="min-h-20 space-y-1.5 px-3 py-2">
          {empty ? <p className="text-muted-foreground">Nothing to preview.</p> : null}
          <CommentBody body={body} />
        </div>
      ) : (
        // iOS Safari zooms into a focused field under 16px, so only a mouse gets the smaller text.
        <Textarea
          ref={area}
          aria-label="Comment"
          placeholder="Write a comment. Markdown works."
          value={body}
          onChange={(event) => setBody(event.target.value)}
          rows={3}
          className="max-h-64 min-h-20 resize-y rounded-none border-0 bg-transparent px-3 py-2 text-base shadow-none focus-visible:ring-0 md:text-base pointer-fine:text-[13px] dark:bg-transparent"
        />
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 border-t border-border px-2 py-1.5">
        <span className="hidden items-center gap-1 text-xs whitespace-nowrap text-muted-foreground pointer-fine:flex">
          {IS_APPLE ? (
            <Kbd>⌘↵</Kbd>
          ) : (
            <KbdGroup>
              <Kbd>Ctrl</Kbd>
              <Kbd>↵</Kbd>
            </KbdGroup>
          )}{" "}
          to save
        </span>
        <span className="ml-auto flex items-center gap-2">
          <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="button" size="sm" disabled={empty} onClick={save}>
            {initial === undefined ? "Add comment" : "Save"}
          </Button>
        </span>
      </div>
    </div>
  );
}

/** One of the user's comments, with edit and delete. */
export function YourComment({
  comment,
  showLine = false,
}: {
  comment: ReviewComment;
  /** Show the source line even for single-line targets (used in rendered Markdown, where no gutter shows line numbers). */
  showLine?: boolean;
}) {
  const { edit, remove } = useReviewComments();
  const [editing, setEditing] = useState(false);
  const lineWho =
    comment.target.kind === "lines"
      ? showLine
        ? lineRangeLabel(comment.target, false)
        : comment.target.start !== comment.target.end
          ? `lines ${comment.target.start}–${comment.target.end}`
          : undefined
      : undefined;
  if (editing) {
    return (
      <CommentComposer
        initial={comment.body}
        targetLabel={
          showLine && comment.target.kind === "lines" ? lineRangeLabel(comment.target) : undefined
        }
        onSave={(body) => {
          edit(comment.id, body);
          setEditing(false);
        }}
        onCancel={() => setEditing(false)}
      />
    );
  }
  return (
    <PinCard
      tone="person"
      label="Your comment"
      icon={UserPenIcon}
      kicker={<PinKicker kind="Your comment" who={lineWho} />}
      action={
        <span className="flex gap-1">
          <IconAction label="Edit comment" onClick={() => setEditing(true)} icon={PencilIcon} />
          <IconAction label="Delete comment" onClick={() => remove(comment.id)} icon={Trash2Icon} />
        </span>
      }
    >
      <CommentBody body={comment.body} />
    </PinCard>
  );
}

/** The user's comments on one target, then a composer while `composing`. */
export function CommentThread({
  target,
  comments,
  composing,
  draftBody,
  onDraftBodyChange,
  onDone,
  className,
  showLine = false,
}: {
  target: CommentTarget;
  comments: readonly ReviewComment[];
  composing: boolean;
  draftBody?: string;
  onDraftBodyChange?: (body: string) => void;
  onDone: () => void;
  className?: string;
  showLine?: boolean;
}) {
  const { add } = useReviewComments();
  if (comments.length === 0 && !composing) return null;
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      {comments.map((comment) => (
        <YourComment key={comment.id} comment={comment} showLine={showLine} />
      ))}
      {composing ? (
        <CommentComposer
          value={draftBody}
          onValueChange={onDraftBodyChange}
          targetLabel={showLine && target.kind === "lines" ? lineRangeLabel(target) : undefined}
          onSave={(body) => {
            add(target, body);
            onDone();
          }}
          onCancel={onDone}
        />
      ) : null}
    </div>
  );
}

/**
 * A comment button for text the review wrote, and the thread to show under that text.
 * The caller places both, so the button can sit in a heading and the thread under the body.
 */
export function useTextComments(target: TextTarget) {
  const { comments } = useReviewComments();
  const [composing, setComposing] = useState(false);
  // The quote must match too: a regenerated review can move or reword the text under one key.
  const own = comments.filter(
    (comment) =>
      comment.target.kind === "text" &&
      comment.target.key === target.key &&
      comment.target.quote === target.quote,
  );
  return {
    button: (
      <AddCommentButton label={`Comment on ${target.label}`} onClick={() => setComposing(true)} />
    ),
    thread: (
      <CommentThread
        target={target}
        comments={own}
        composing={composing}
        onDone={() => setComposing(false)}
        className="mt-1.5"
      />
    ),
  };
}

export const AddCommentButton = (props: {
  label: string;
  onClick: () => void;
  className?: string;
}) => <IconAction {...props} hint="Add a comment" icon={MessageSquarePlusIcon} />;

const IconAction = ({
  label,
  hint,
  onClick,
  icon: Icon,
  className,
}: {
  label: string;
  hint?: string;
  onClick: () => void;
  icon: typeof PencilIcon;
  className?: string;
}) => (
  <Tip label={hint ?? label}>
    <Button
      type="button"
      size="icon-xs"
      variant="ghost"
      aria-label={label}
      onClick={onClick}
      className={cn(
        "size-5 text-muted-foreground hover:text-foreground [&_svg:not([class*='size-'])]:size-3.5",
        className,
      )}
    >
      <Icon aria-hidden />
    </Button>
  </Tip>
);

/**
 * The user's comments in one list, sent to a coding agent as one prompt. The button shows once
 * there is a comment; an open sheet stays open when the last one is deleted.
 */
export function CommentsSheet({ triggerClassName }: { triggerClassName?: string }) {
  const { meta } = useReview();
  const { comments, remove, clear } = useReviewComments();
  const [open, setOpen] = useState(false);
  const [showPrompt, setShowPrompt] = useState(false);
  const [promptMode, setPromptMode] = useState<CommentsPromptMode>(readStoredCommentsPromptMode);
  if (comments.length === 0 && !open) return null;

  const setMode = (next: CommentsPromptMode) => {
    setPromptMode(next);
    writeStoredCommentsPromptMode(next);
  };
  const prompt = commentsPrompt(meta, comments, promptMode);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <Tip label="Your comments">
        <SheetTrigger asChild>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className={cn("text-muted-foreground", triggerClassName)}
            aria-label={`Your comments: ${comments.length}`}
          >
            <MessageSquareTextIcon />
            <Badge variant="neutral" size="sm" className="tabular-nums">
              {comments.length}
            </Badge>
          </Button>
        </SheetTrigger>
      </Tip>
      <SheetContent side="right" className="w-[min(28rem,92vw)] gap-0 p-0 sm:max-w-none">
        <SheetHeader className="gap-0.5 border-b border-border pr-12">
          <SheetTitle>Your comments</SheetTitle>
          <SheetDescription>Send them to a coding agent as one prompt.</SheetDescription>
        </SheetHeader>
        {comments.length === 0 ? (
          <p className="flex-1 p-4 text-[13px] text-muted-foreground">No comments.</p>
        ) : null}
        <ol className="m-0 min-h-0 flex-1 list-none space-y-4 overflow-y-auto p-4 empty:hidden">
          {comments.map((comment, index) => (
            <li key={comment.id} className="text-[13px] leading-relaxed">
              <div className="mb-1 flex items-start gap-2">
                <span className={cn("min-w-0 flex-1 break-words", labelText)}>
                  {index + 1}.{" "}
                  {comment.target.kind === "lines" ? (
                    <code className="font-mono">{commentLabel(comment.target)}</code>
                  ) : (
                    commentLabel(comment.target)
                  )}
                </span>
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  aria-label={`Delete comment ${index + 1}`}
                  onClick={() => remove(comment.id)}
                  className="size-5 shrink-0 text-muted-foreground hover:text-foreground [&_svg:not([class*='size-'])]:size-3.5"
                >
                  <Trash2Icon aria-hidden />
                </Button>
              </div>
              <div className="space-y-1.5 border-l-2 border-foreground/45 pl-3">
                <CommentBody body={comment.body} />
              </div>
            </li>
          ))}
        </ol>
        {comments.length > 0 ? (
          <>
            <Collapsible
              open={showPrompt}
              onOpenChange={setShowPrompt}
              className="border-t border-border px-4 py-2 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <DisclosureToggle label="Prompt" className="py-0.5 text-muted-foreground" />
                <Segmented label="Prompt format" size="sm">
                  <SegmentedItem
                    active={promptMode === "full"}
                    onClick={() => setMode("full")}
                    hint="Include instructions and git pin"
                  >
                    Full
                  </SegmentedItem>
                  <SegmentedItem
                    active={promptMode === "comments"}
                    onClick={() => setMode("comments")}
                    hint="Only the comments and where each was made"
                  >
                    Comments only
                  </SegmentedItem>
                </Segmented>
              </div>
              <CollapsibleContent>
                <pre className="mt-2 max-h-56 overflow-auto rounded-md bg-muted p-2 font-mono text-[11px] whitespace-pre-wrap">
                  {prompt}
                </pre>
              </CollapsibleContent>
            </Collapsible>
            <SheetFooter className="mt-0 flex-row items-center justify-between border-t border-border">
              <ConfirmDialog
                trigger={
                  <Button type="button" size="sm" variant="ghost">
                    Delete all
                  </Button>
                }
                title="Delete all comments?"
                description={`This removes all ${comments.length} ${comments.length === 1 ? "comment" : "comments"} from this review.`}
                actionLabel="Delete all"
                onConfirm={clear}
              />
              <AskAgent prompt={prompt} scope="comments" />
            </SheetFooter>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function ConfirmDialog({
  trigger,
  title,
  description,
  actionLabel,
  onConfirm,
}: {
  trigger: ReactNode;
  title: string;
  description: ReactNode;
  actionLabel: string;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent size="sm">
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onConfirm}>
            {actionLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
