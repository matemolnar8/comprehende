import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  BoldIcon,
  CodeIcon,
  LinkIcon,
  MessageSquarePlusIcon,
  PencilIcon,
  Trash2Icon,
  UserPenIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import { Segmented, SegmentedItem } from "@/components/ui/segmented.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip.tsx";
import { cn } from "@/lib/utils.ts";
import { useReviewComments } from "../lib/ReviewCommentsProvider.tsx";
import type { CommentTarget, ReviewComment, TextTarget } from "../lib/review-comments.ts";
import { CommentBody } from "./CommentPin.tsx";
import { Kbd } from "./Kbd.tsx";
import { PinCard, PinKicker } from "./NotePin.tsx";

const MARKS = [
  { label: "Bold", icon: BoldIcon, before: "**", after: "**" },
  { label: "Code", icon: CodeIcon, before: "`", after: "`" },
  { label: "Link", icon: LinkIcon, before: "[", after: "](url)" },
] as const;

const SAVE_KEYS = /Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘↵" : "Ctrl ↵";

/** A small Markdown box: write or preview, three marks, Ctrl or Cmd + Enter saves, Escape cancels. */
export function CommentComposer(props: {
  initial?: string;
  onSave: (body: string) => void;
  onCancel: () => void;
}) {
  const [body, setBody] = useState(props.initial ?? "");
  const [preview, setPreview] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  // Focus again a frame later: a diff moves its annotation rows after they mount, and a moved node
  // loses focus. The first focus keeps the keys typed before that frame.
  useEffect(() => {
    area.current?.focus();
    const id = requestAnimationFrame(() => {
      if (area.current !== null && document.activeElement !== area.current) {
        area.current.focus();
      }
    });
    return () => cancelAnimationFrame(id);
  }, [preview]);
  const empty = body.trim() === "";
  const save = () => {
    if (!empty) {
      props.onSave(body.trim());
    }
  };

  const mark = (before: string, after: string) => {
    const node = area.current;
    if (node === null) {
      return;
    }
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
      props.onCancel();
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
        <span className="ml-auto flex">
          {MARKS.map(({ label, icon: Icon, before, after }) => (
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
        <textarea
          ref={area}
          aria-label="Comment"
          placeholder="Write a comment. Markdown works."
          value={body}
          onChange={(event) => setBody(event.target.value)}
          rows={3}
          className="block min-h-20 w-full resize-y bg-transparent px-3 py-2 text-base outline-none placeholder:text-muted-foreground pointer-fine:text-[13px]"
        />
      )}
      <div className="flex items-center justify-end gap-2 border-t border-border px-2 py-1.5">
        <span className="mr-auto hidden items-center gap-1 text-xs text-muted-foreground pointer-fine:flex">
          <Kbd>{SAVE_KEYS}</Kbd> to save
        </span>
        <Button type="button" size="sm" variant="ghost" onClick={props.onCancel}>
          Cancel
        </Button>
        <Button type="button" size="sm" disabled={empty} onClick={save}>
          {props.initial === undefined ? "Add comment" : "Save"}
        </Button>
      </div>
    </div>
  );
}

/** One of the user's comments, with edit and delete. */
export function YourComment(props: { comment: ReviewComment }) {
  const { edit, remove } = useReviewComments();
  const [editing, setEditing] = useState(false);
  const { comment } = props;
  if (editing) {
    return (
      <CommentComposer
        initial={comment.body}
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
      kicker={
        <PinKicker
          kind="Your comment"
          who={
            comment.target.kind === "lines" && comment.target.start !== comment.target.end
              ? `lines ${comment.target.start}–${comment.target.end}`
              : undefined
          }
        />
      }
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
export function CommentThread(props: {
  target: CommentTarget;
  comments: readonly ReviewComment[];
  composing: boolean;
  onDone: () => void;
  className?: string;
}) {
  const { add } = useReviewComments();
  if (props.comments.length === 0 && !props.composing) {
    return null;
  }
  return (
    <div className={cn("flex flex-col gap-1", props.className)}>
      {props.comments.map((comment) => (
        <YourComment key={comment.id} comment={comment} />
      ))}
      {props.composing ? (
        <CommentComposer
          onSave={(body) => {
            add(props.target, body);
            props.onDone();
          }}
          onCancel={props.onDone}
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

export function AddCommentButton(props: {
  label: string;
  onClick: () => void;
  className?: string;
}) {
  return (
    <IconAction
      label={props.label}
      hint="Add a comment"
      onClick={props.onClick}
      icon={MessageSquarePlusIcon}
      className={props.className}
    />
  );
}

function IconAction(props: {
  label: string;
  hint?: string;
  onClick: () => void;
  icon: typeof PencilIcon;
  className?: string;
}) {
  const Icon = props.icon;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={props.label}
          onClick={props.onClick}
          className={cn(
            "inline-flex size-5 items-center justify-center rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50",
            props.className,
          )}
        >
          <Icon aria-hidden className="size-3.5" />
        </button>
      </TooltipTrigger>
      <TooltipContent>{props.hint ?? props.label}</TooltipContent>
    </Tooltip>
  );
}
