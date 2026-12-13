import { useId, useState } from "react";
import { MessageSquareTextIcon, Trash2Icon } from "lucide-react";
import type { ReviewMeta } from "../api.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Segmented, SegmentedItem } from "@/components/ui/segmented.tsx";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip.tsx";
import { cn } from "@/lib/utils.ts";
import { useReviewComments } from "../lib/ReviewCommentsProvider.tsx";
import {
  commentLabel,
  commentsPrompt,
  readStoredCommentsPromptMode,
  writeStoredCommentsPromptMode,
  type CommentsPromptMode,
} from "../lib/review-comments.ts";
import { AskAgent } from "./AskAgent.tsx";
import { CommentBody } from "./CommentPin.tsx";
import { DisclosureToggle, labelText } from "./Kicker.tsx";

/**
 * The user's comments in one list, sent to a coding agent as one prompt. The button shows once
 * there is a comment; an open sheet stays open when the last one is deleted.
 */
export function CommentsSheet(props: { meta: ReviewMeta; triggerClassName?: string }) {
  const { comments, remove, clear } = useReviewComments();
  const [open, setOpen] = useState(false);
  const [showPrompt, setShowPrompt] = useState(false);
  const [promptMode, setPromptMode] = useState<CommentsPromptMode>(readStoredCommentsPromptMode);
  const promptId = useId();
  if (comments.length === 0 && !open) {
    return null;
  }
  const selectPromptMode = (next: CommentsPromptMode) => {
    setPromptMode(next);
    writeStoredCommentsPromptMode(next);
  };
  const prompt = commentsPrompt(props.meta, comments, promptMode);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <SheetTrigger asChild>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className={cn("text-muted-foreground", props.triggerClassName)}
              aria-label={`Your comments: ${comments.length}`}
            >
              <MessageSquareTextIcon />
              <Badge variant="neutral" size="sm" className="tabular-nums">
                {comments.length}
              </Badge>
            </Button>
          </SheetTrigger>
        </TooltipTrigger>
        <TooltipContent>Your comments</TooltipContent>
      </Tooltip>
      <SheetContent side="right" className="w-[min(28rem,92vw)] p-0">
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
                <button
                  type="button"
                  aria-label={`Delete comment ${index + 1}`}
                  onClick={() => remove(comment.id)}
                  className="inline-flex size-5 shrink-0 items-center justify-center rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  <Trash2Icon aria-hidden className="size-3.5" />
                </button>
              </div>
              <div className="space-y-1.5 border-l-2 border-foreground/45 pl-3">
                <CommentBody body={comment.body} />
              </div>
            </li>
          ))}
        </ol>
        {comments.length > 0 ? (
          <>
            <div className="border-t border-border px-4 py-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <DisclosureToggle
                  label="Prompt"
                  open={showPrompt}
                  controls={promptId}
                  onToggle={() => setShowPrompt((value) => !value)}
                  className="py-0.5 text-muted-foreground"
                />
                <Segmented label="Prompt format" size="sm">
                  <SegmentedItem
                    active={promptMode === "full"}
                    onClick={() => selectPromptMode("full")}
                    hint="Include instructions and git pin"
                  >
                    Full
                  </SegmentedItem>
                  <SegmentedItem
                    active={promptMode === "comments"}
                    onClick={() => selectPromptMode("comments")}
                    hint="Only the comments and where each was made"
                  >
                    Comments only
                  </SegmentedItem>
                </Segmented>
              </div>
              {showPrompt ? (
                <pre
                  id={promptId}
                  className="mt-2 max-h-56 overflow-auto rounded-md bg-muted p-2 font-mono text-[11px] whitespace-pre-wrap"
                >
                  {prompt}
                </pre>
              ) : null}
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-border p-4">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  if (window.confirm(`Delete all ${comments.length} comments?`)) {
                    clear();
                  }
                }}
              >
                Delete all
              </Button>
              <AskAgent prompt={prompt} scope="comments" />
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
