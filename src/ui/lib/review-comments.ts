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

/** A diff file. The base side of a renamed file has its old path. */
type DiffFile = { path: string; oldPath?: string };

function sidePath(file: DiffFile, side: LineTarget["side"]): string {
  return side === "old" ? (file.oldPath ?? file.path) : file.path;
}

/** The line comments on either side of one diff file. */
export function lineCommentsOn(comments: readonly ReviewComment[], file: DiffFile): LineComment[] {
  return comments.filter(
    (comment): comment is LineComment =>
      comment.target.kind === "lines" &&
      comment.target.path === sidePath(file, comment.target.side),
  );
}

export function commentsStorageKey(baseSha: string, headSha: string): string {
  return `comprehende.comments.${baseSha}.${headSha}`;
}

/** Bad or old data reads as no comments: a draft is not worth a broken page. */
export function parseStoredComments(raw: string | null): ReviewComment[] {
  if (raw === null || raw === "") {
    return [];
  }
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
  const [start, end] =
    range.start <= range.end ? [range.start, range.end] : [range.end, range.start];
  return { kind: "lines", path, side, start, end };
}

export function selectedRange(target: LineTarget): SelectedLineRange {
  const side = target.side === "old" ? "deletions" : "additions";
  return { start: target.start, end: target.end, side, endSide: side };
}

/** `src/a.ts:4` or `src/a.ts:4-9`, with `(base)` when the lines are on the old side. */
export function lineTargetLabel(target: LineTarget): string {
  const lines = target.start === target.end ? `${target.end}` : `${target.start}-${target.end}`;
  return `${target.path}:${lines}${target.side === "old" ? " (base)" : ""}`;
}

export function commentLabel(target: CommentTarget): string {
  return target.kind === "lines" ? lineTargetLabel(target) : target.label;
}

export type CommentsPromptMode = "full" | "comments";

export const COMMENTS_PROMPT_MODE_STORAGE_KEY = "comprehende.comments-prompt-mode";

export function parseCommentsPromptMode(raw: string | null): CommentsPromptMode {
  return raw === "comments" ? "comments" : "full";
}

export function readStoredCommentsPromptMode(): CommentsPromptMode {
  return parseCommentsPromptMode(readKey(localStorage, COMMENTS_PROMPT_MODE_STORAGE_KEY));
}

export function writeStoredCommentsPromptMode(mode: CommentsPromptMode): void {
  writeKey(localStorage, COMMENTS_PROMPT_MODE_STORAGE_KEY, mode);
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
  const items = comments.map((comment, i) => {
    const { target } = comment;
    return joinBlocks([
      `### ${i + 1}. ${target.kind === "lines" ? `\`${lineTargetLabel(target)}\`` : target.label}`,
      target.kind === "text" ? quote(agentCitations(target.quote, sources)) : null,
      comment.body.trim(),
    ]);
  });
  if (mode === "comments") {
    return joinBlocks(items);
  }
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

const CITATION = new RegExp(
  `\\[([^\\]]*)\\]\\(\\s*${SOURCE_HREF_PREFIX}([^)\\s]+)(?:\\s+"[^"]*")?\\s*\\)`,
  "g",
);

/** A `[text](source:id)` link works only in this UI. The agent gets the source URL, or the text alone. */
function agentCitations(text: string, sources: readonly Source[]): string {
  return text.replaceAll(CITATION, (_match, label: string, id: string) => {
    const found = sources.find((source) => source.id === id);
    const url = found === undefined ? undefined : sourceUrl(found);
    return url === undefined ? label : `[${label}](${url})`;
  });
}

function quote(text: string): string {
  return text
    .trim()
    .split("\n")
    .map((line) => (line === "" ? ">" : `> ${line}`))
    .join("\n");
}
