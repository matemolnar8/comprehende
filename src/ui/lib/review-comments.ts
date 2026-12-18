import {
  createContext,
  createElement,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { SelectedLineRange } from "@pierre/diffs";
import * as z from "zod";
import { joinBlocks, pinBlock } from "../../api/agent-md.ts";
import type { ApiReview } from "../../api/types.ts";
import { SOURCE_HREF_PREFIX, sourceUrl } from "../../schema/source.ts";
import type { Source } from "../../schema/types.ts";
import { readKey, writeKey } from "./storage.ts";

const LineTarget = z.object({
  kind: z.literal("lines"),
  path: z.string(),
  side: z.enum(["old", "new"]),
  start: z.number().int().positive(),
  end: z.number().int().positive(),
});

/** Text the review wrote, such as a group's why or an agent note. The quote goes into the prompt. */
const TextTarget = z.object({
  kind: z.literal("text"),
  /** Stable id of the text on the page, so its comments show beside it. */
  key: z.string(),
  label: z.string(),
  quote: z.string(),
});

const ReviewComment = z.object({
  id: z.string(),
  target: z.discriminatedUnion("kind", [LineTarget, TextTarget]),
  body: z.string(),
});

export type LineTarget = z.infer<typeof LineTarget>;
export type TextTarget = z.infer<typeof TextTarget>;
export type CommentTarget = ReviewComment["target"];
export type ReviewComment = z.infer<typeof ReviewComment>;
export type LineComment = ReviewComment & { target: LineTarget };
export type CommentsPromptMode = "full" | "comments";

/** A diff file. The base side of a renamed file has its old path. */
type DiffFile = { path: string; oldPath?: string };
const sidePath = (file: DiffFile, side: LineTarget["side"]) =>
  side === "old" ? (file.oldPath ?? file.path) : file.path;

/** The line comments on either side of one diff file. */
export function lineCommentsOn(comments: readonly ReviewComment[], file: DiffFile): LineComment[] {
  return comments.filter(
    (comment): comment is LineComment =>
      comment.target.kind === "lines" &&
      comment.target.path === sidePath(file, comment.target.side),
  );
}

export const commentsStorageKey = (baseSha: string, headSha: string) =>
  `comprehende.comments.${baseSha}.${headSha}`;

/** Bad or old data reads as no comments: a draft is not worth a broken page. */
export function parseStoredComments(raw: string | null): ReviewComment[] {
  if (!raw) return [];
  try {
    const parsed = z.array(ReviewComment).safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

/** A drag can cross sides in a unified diff. Then the comment keeps only its last line. */
export function lineTargetFromRange(file: DiffFile, range: SelectedLineRange): LineTarget {
  const endSide = range.endSide ?? range.side;
  const side = endSide === "deletions" ? "old" : "new";
  const path = sidePath(file, side);
  if ((range.side ?? endSide) !== endSide) {
    return { kind: "lines", path, side, start: range.end, end: range.end };
  }
  const start = Math.min(range.start, range.end);
  const end = Math.max(range.start, range.end);
  return { kind: "lines", path, side, start, end };
}

export function selectedRange(target: LineTarget): SelectedLineRange {
  const side = target.side === "old" ? "deletions" : "additions";
  return { start: target.start, end: target.end, side, endSide: side };
}

type HunkRange = {
  deletionStart: number;
  deletionCount: number;
  additionStart: number;
  additionCount: number;
};

function lastOverlappingLine(
  hunks: readonly HunkRange[],
  target: Pick<LineTarget, "side" | "start" | "end">,
): number | undefined {
  let lastOverlap: number | undefined;
  for (const hunk of hunks) {
    const start = target.side === "old" ? hunk.deletionStart : hunk.additionStart;
    const count = target.side === "old" ? hunk.deletionCount : hunk.additionCount;
    if (count <= 0) continue;
    const end = start + count - 1;
    if (target.end >= start && target.end <= end) return target.end;
    const lo = Math.max(target.start, start);
    const hi = Math.min(target.end, end);
    if (lo <= hi && (lastOverlap === undefined || hi > lastOverlap)) {
      lastOverlap = hi;
    }
  }
  return lastOverlap;
}

/**
 * Where a line comment anchors inside a diff's hunks. When `target.end` is shown, it anchors there;
 * otherwise, if `[target.start, target.end]` overlaps a shown hunk (for example a wrapped Markdown
 * block longer than git's context), it anchors on the last shown line inside `[start, end]`.
 * When `allHunks` is given (focus-sliced files), returns `undefined` if another slice owns a later
 * overlapping line so the comment never renders twice.
 */
export function anchorLineInHunks(
  hunks: readonly HunkRange[],
  target: Pick<LineTarget, "side" | "start" | "end">,
  allHunks?: readonly HunkRange[],
): number | undefined {
  const local = lastOverlappingLine(hunks, target);
  if (allHunks !== undefined) {
    const overall = lastOverlappingLine(allHunks, target);
    if (overall !== undefined && local !== overall) return undefined;
  }
  return local ?? target.end;
}

/** `src/a.ts:4` or `src/a.ts:4-9`, with `(base)` when the lines are on the old side. */
export function lineTargetLabel(target: LineTarget): string {
  const lines = target.start === target.end ? `${target.end}` : `${target.start}-${target.end}`;
  return `${target.path}:${lines}${target.side === "old" ? " (base)" : ""}`;
}

/** `Line 4`, `Lines 4–9`, `Base line 4`, or `Base lines 4–9` (lowercase when `capitalize` is false). */
export function lineRangeLabel(
  target: Pick<LineTarget, "side" | "start" | "end">,
  capitalize = true,
): string {
  const single = target.start === target.end;
  const range = single ? `${target.end}` : `${target.start}–${target.end}`;
  const noun = single ? "line" : "lines";
  if (target.side === "old") {
    return `${capitalize ? "Base" : "base"} ${noun} ${range}`;
  }
  return `${capitalize ? noun[0]!.toUpperCase() + noun.slice(1) : noun} ${range}`;
}

export function commentLabel(target: CommentTarget): string {
  return target.kind === "lines" ? lineTargetLabel(target) : target.label;
}

export const COMMENTS_PROMPT_MODE_STORAGE_KEY = "comprehende.comments-prompt-mode";
export const parseCommentsPromptMode = (raw: string | null): CommentsPromptMode =>
  raw === "comments" ? "comments" : "full";
export const readStoredCommentsPromptMode = () =>
  parseCommentsPromptMode(readKey(localStorage, COMMENTS_PROMPT_MODE_STORAGE_KEY));
export const writeStoredCommentsPromptMode = (mode: CommentsPromptMode) =>
  writeKey(localStorage, COMMENTS_PROMPT_MODE_STORAGE_KEY, mode);

const CITATION = new RegExp(
  `\\[([^\\]]*)\\]\\(\\s*${SOURCE_HREF_PREFIX}([^)\\s]+)(?:\\s+"[^"]*")?\\s*\\)`,
  "g",
);

/** A `[text](source:id)` link works only in this UI. The agent gets the source URL, or the text alone. */
function formatQuotedText(quote: string, sources: readonly Source[]): string {
  return quote
    .replaceAll(CITATION, (_match, label: string, id: string) => {
      const found = sources.find((source) => source.id === id);
      const url = found === undefined ? undefined : sourceUrl(found);
      return url === undefined ? label : `[${label}](${url})`;
    })
    .trim()
    .split("\n")
    .map((line) => (line === "" ? ">" : `> ${line}`))
    .join("\n");
}

/** One prompt that hands every comment to a coding agent. Forge steps stay with the agent. In `"comments"` mode, omits instructions and pin. */
export function commentsPrompt(
  review: Pick<ApiReview, "repo" | "resolved" | "commits"> & {
    document: { sources?: readonly Source[] };
  },
  comments: readonly ReviewComment[],
  mode: CommentsPromptMode = "full",
): string {
  const sources = review.document.sources ?? [];
  const items = comments.map(({ target, body }, index) => {
    const heading = target.kind === "lines" ? `\`${lineTargetLabel(target)}\`` : target.label;
    const quoted = target.kind === "text" ? formatQuotedText(target.quote, sources) : null;
    return joinBlocks([`### ${index + 1}. ${heading}`, quoted, body.trim()]);
  });
  if (mode === "comments") return joinBlocks(items);
  return joinBlocks([
    "I reviewed this git change and wrote the comments below. Act on them.",
    [
      "- Read the lines or the text each comment points at first. Live git wins over the comment.",
      "- If this change is mine, fix each comment in the code.",
      "- If someone else owns it, post each comment where the change is under review, on its line when it has one. Show me the comments before you post them.",
      "- Answer a comment that asks a question.",
      "- At the end, list the comments you did not act on, and why.",
    ].join("\n"),
    pinBlock(review, { commits: false }),
    "## Comments",
    ...items,
  ]);
}

type ReviewCommentsValue = {
  comments: readonly ReviewComment[];
  add: (target: CommentTarget, body: string) => void;
  edit: (id: string, body: string) => void;
  remove: (id: string) => void;
  clear: () => void;
};

const ReviewCommentsContext = createContext<ReviewCommentsValue | null>(null);

export function ReviewCommentsProvider(props: {
  baseSha: string;
  headSha: string;
  children: ReactNode;
}) {
  const key = commentsStorageKey(props.baseSha, props.headSha);
  const [comments, setComments] = useState(() => parseStoredComments(readKey(localStorage, key)));
  useEffect(() => {
    setComments(parseStoredComments(readKey(localStorage, key)));
  }, [key]);
  const value = useMemo(() => {
    const update = (change: (list: readonly ReviewComment[]) => ReviewComment[]) => {
      setComments((current) => {
        const next = change(current);
        writeKey(localStorage, key, JSON.stringify(next));
        return next;
      });
    };
    return {
      comments,
      add: (target: CommentTarget, body: string) => {
        update((list) => {
          const maxId = Math.max(0, ...list.map((comment) => Number.parseInt(comment.id, 10) || 0));
          return [...list, { id: String(maxId + 1), target, body }];
        });
      },
      edit: (id: string, body: string) => {
        update((list) =>
          list.map((comment) => (comment.id === id ? { ...comment, body } : comment)),
        );
      },
      remove: (id: string) => {
        update((list) => list.filter((comment) => comment.id !== id));
      },
      clear: () => {
        update(() => []);
      },
    };
  }, [comments, key]);
  return createElement(ReviewCommentsContext.Provider, { value }, props.children);
}

export function useReviewComments(): ReviewCommentsValue {
  const value = useContext(ReviewCommentsContext);
  if (value === null)
    throw new Error("useReviewComments must be used within ReviewCommentsProvider");
  return value;
}
