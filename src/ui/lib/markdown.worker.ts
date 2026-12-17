import { markdownFileRows, markdownRows, type HunkLines, type MdRow } from "./markdown-diff.ts";

export type MarkdownJob =
  | { kind: "diff"; old: string | undefined; new: string | undefined; hunks: readonly HunkLines[] }
  | { kind: "file"; source: string };
export type MarkdownRequest = { id: number; job: MarkdownJob };
export type MarkdownReply = { id: number; rows: MdRow[] | null };

addEventListener("message", ({ data: { id, job } }: MessageEvent<MarkdownRequest>) => {
  let rows: MdRow[] | null;
  try {
    rows =
      job.kind === "diff"
        ? markdownRows(job.old, job.new, job.hunks)
        : markdownFileRows(job.source);
  } catch (cause: unknown) {
    console.error(cause);
    rows = null;
  }
  postMessage({ id, rows } satisfies MarkdownReply);
});
