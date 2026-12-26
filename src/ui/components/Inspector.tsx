import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowLeftIcon } from "lucide-react";
import { isMarkdownPath } from "../../api/markdown.ts";
import type { ApiBlameLine } from "../../api/types.ts";
import { groupBlameRuns } from "../../schema/hunk-meta.ts";
import { isImagePath } from "../../schema/image.ts";
import { ApiFetchError, fetchBlame, fetchFile, resourceHref, type FileStatus } from "../api.ts";
import {
  BlameStamp,
  InReviewBadge,
  PierreFile,
  blameGutterCss,
  type FileAnnotation,
} from "../PierreDiff.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Kbd } from "@/components/ui/kbd.tsx";
import { Segmented, SegmentedItem } from "@/components/ui/segmented.tsx";
import { Separator } from "@/components/ui/separator.tsx";
import { Tip } from "@/components/ui/tooltip.tsx";
import { useImage } from "../lib/image-loader.ts";
import { useReview } from "../lib/review-ctx.tsx";
import { useMarkdownView } from "../lib/theme.ts";
import { waitCopy } from "../lib/wait.ts";
import { MarkdownFile, MarkdownViewControl, useMarkdownFileRows } from "./MarkdownDiff.tsx";
import { WaitMark } from "./WaitMark.tsx";

export function Inspector() {
  const { meta, inspector, wrap, refreshId, setInspector, onCloseInspector: onClose } = useReview();
  const rangeShas = useMemo(
    () => new Set(meta.commits.map((commit) => commit.sha)),
    [meta.commits],
  );
  const [content, setContent] = useState("");
  // The path on the side shown. A renamed file has another path at base.
  const [contentPath, setContentPath] = useState(inspector?.path ?? "");
  const [blame, setBlame] = useState<ApiBlameLine[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [gutterWidth, setGutterWidth] = useState(0);
  const image = inspector !== null && isImagePath(inspector.path);
  const imageUrl =
    image && inspector !== null
      ? resourceHref({ kind: "image", path: inspector.path, side: inspector.side })
      : undefined;
  const imageState = useImage(imageUrl, "visible");
  const fileMeta =
    inspector === null
      ? undefined
      : (meta.files.find((entry) => entry.path === inspector.path) ??
        meta.files.find((entry) => entry.oldPath === inspector.path));
  const imageLoading = image && imageState === undefined;
  const imageError =
    image && imageState === "error" ? inspectorImageError(inspector.side, fileMeta) : null;
  const busy = image ? imageLoading : loading;
  const activeError = image ? imageError : error;
  const markdown =
    inspector !== null && !image && inspector.mode === "file" && isMarkdownPath(inspector.path);
  const markdownView = useMarkdownView();
  const shown =
    inspector !== null && !image && inspector.mode === "file" && error === null && !loading;
  // Null when the file cannot be read as Markdown: its source still shows.
  const markdownRows = useMarkdownFileRows(
    markdown && markdownView === "rendered" && shown ? content : undefined,
  );
  const rendered = markdown && markdownView === "rendered" && markdownRows !== null;
  const blameContents = useMemo(
    () => (blame === null ? "" : blame.map((line) => line.text).join("\n")),
    [blame],
  );
  // Each stamp heads the run below it: it sits after the last line of the run before.
  // The first run has no line above it, so its stamp sits over the file.
  const blameStamps = useMemo(() => {
    if (blame === null) return undefined;
    const runs: FileAnnotation[] = groupBlameRuns(blame).map((run) => ({
      lineNumber: run.lineNumber - 1,
      metadata: {
        sha: run.sha,
        author: run.author,
        timestamp: run.timestamp,
        summary: run.summary,
        lines: run.lines,
        start: run.lineNumber,
        inRange: rangeShas.has(run.sha),
      },
    }));
    const [first, ...rest] = runs;
    return first === undefined
      ? undefined
      : {
          first: first.metadata,
          rest,
          gutterCss: blameGutterCss(runs.map((run) => run.metadata)),
          anyInRange: runs.some((run) => run.metadata.inRange),
        };
  }, [blame, rangeShas]);

  useEffect(() => {
    if (inspector === null) return;
    let cancelled = false;
    setError(null);
    setLoading(true);
    setContent("");
    setBlame(null);
    if (image) {
      setLoading(false);
      return;
    }
    const req =
      inspector.mode === "file"
        ? fetchFile(inspector.path, inspector.side).then((payload) => {
            if (!cancelled) {
              setContent(payload.content);
              setContentPath(payload.path);
            }
          })
        : fetchBlame(inspector.path, inspector.side).then((payload) => {
            if (!cancelled) setBlame(payload.lines);
          });
    void req
      .catch((cause: unknown) => {
        if (!cancelled) setError(inspectorErrorMessage(cause, inspector, fileMeta));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fileMeta, image, inspector, refreshId]);

  if (inspector === null) return null;
  const sep = (
    <Separator
      orientation="vertical"
      className="data-[orientation=vertical]:h-5 max-[800px]:mb-1.5"
    />
  );

  return (
    <div className="review-inspector flex h-full min-h-0 flex-col" aria-busy={busy}>
      <div className="flex flex-wrap items-center gap-3 px-4 pt-3 pb-3 min-[800px]:px-8 min-[800px]:pt-6 min-[800px]:pb-4">
        <Tip
          label={
            <>
              Back to the diff <Kbd>esc</Kbd>
            </>
          }
          className="flex items-center gap-2"
        >
          <Button type="button" size="sm" variant="outline" onClick={onClose}>
            <ArrowLeftIcon />
            Back
          </Button>
        </Tip>
        <strong className="min-w-0 truncate font-mono text-sm font-medium">{inspector.path}</strong>
        <div className="ml-auto flex items-center gap-3 max-[800px]:items-end">
          <Control caption="Version">
            <Segmented label="Version">
              <SegmentedItem
                active={inspector.side === "old"}
                onClick={() => setInspector({ ...inspector, side: "old" })}
                hint="The file at base"
              >
                Base
              </SegmentedItem>
              <SegmentedItem
                active={inspector.side === "new"}
                onClick={() => setInspector({ ...inspector, side: "new" })}
                hint="The file at head"
              >
                Head
              </SegmentedItem>
            </Segmented>
          </Control>
          {image ? null : (
            <>
              {sep}
              <Control caption="Mode">
                <Segmented label="Mode">
                  <SegmentedItem
                    active={inspector.mode === "file"}
                    onClick={() => setInspector({ ...inspector, mode: "file" })}
                    hint="Show the whole file"
                  >
                    File
                  </SegmentedItem>
                  <SegmentedItem
                    active={inspector.mode === "blame"}
                    onClick={() => setInspector({ ...inspector, mode: "blame" })}
                    hint="Show who changed each line last"
                  >
                    Blame
                  </SegmentedItem>
                </Segmented>
              </Control>
            </>
          )}
          {markdown ? (
            <>
              {sep}
              <Control caption="View">
                <MarkdownViewControl />
              </Control>
            </>
          ) : null}
        </div>
      </div>
      {activeError !== null ? (
        <p className="px-4 text-warn min-[800px]:px-8">{activeError}</p>
      ) : null}
      {busy && activeError === null ? (
        <div className="px-4 pt-2 min-[800px]:px-8">
          <WaitMark label={image || inspector.mode === "file" ? waitCopy.file : waitCopy.blame} />
        </div>
      ) : null}
      {image && typeof imageState === "object" ? (
        <div className="min-h-0 flex-1 overflow-auto px-4 pb-8 min-[800px]:px-8">
          <img
            src={imageState.src}
            alt={`${inspector.side === "old" ? "Base" : "Head"} ${inspector.path}`}
            className="h-auto max-w-full rounded-lg border border-border bg-[var(--diff-canvas)]"
          />
        </div>
      ) : null}
      {shown ? (
        <div className="min-h-0 flex-1 overflow-auto px-4 pb-8 min-[800px]:px-8">
          <div className="overflow-hidden rounded-lg border border-border">
            <InspectorFileBody
              rendered={rendered}
              markdownRows={markdownRows}
              path={inspector.path}
              contentPath={contentPath}
              side={inspector.side}
              contents={content}
              wrap={wrap}
            />
          </div>
        </div>
      ) : null}
      {!image && inspector.mode === "blame" && error === null && !loading && blame !== null ? (
        <div className="min-h-0 flex-1 overflow-auto px-4 pb-8 min-[800px]:px-8">
          {blameStamps?.anyInRange === true ? (
            <p className="m-0 mb-2 flex items-center gap-1.5 text-xs text-muted-foreground">
              <InReviewBadge />
              Last changed by a commit in this review.
            </p>
          ) : null}
          <div className="overflow-hidden rounded-lg border border-border bg-[var(--diff-canvas)]">
            {blameStamps !== undefined ? (
              <BlameStamp meta={blameStamps.first} indent={gutterWidth} />
            ) : null}
            <PierreFile
              path={inspector.path}
              contents={blameContents}
              wrap={wrap}
              annotations={blameStamps?.rest}
              extraCss={blameStamps?.gutterCss}
              onGutterWidth={setGutterWidth}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}

function InspectorFileBody({
  rendered,
  markdownRows,
  path,
  contentPath,
  side,
  contents,
  wrap,
}: {
  rendered: boolean;
  markdownRows: ReturnType<typeof useMarkdownFileRows>;
  path: string;
  contentPath: string;
  side: "old" | "new";
  contents: string;
  wrap: boolean;
}) {
  if (!rendered) {
    return <PierreFile path={path} contents={contents} wrap={wrap} />;
  }
  if (markdownRows === undefined || markdownRows === null) {
    return <WaitMark label={waitCopy.file} />;
  }
  return <MarkdownFile path={contentPath} side={side} rows={markdownRows} wrap={wrap} />;
}

/** A caption next to its control. Under 800px the caption stacks above it. */
const Control = ({ caption, children }: { caption: string; children: ReactNode }) => (
  <div className="flex items-center gap-2 max-[800px]:flex-col max-[800px]:items-start max-[800px]:gap-1">
    <span aria-hidden className="text-xs text-muted-foreground">
      {caption}
    </span>
    {children}
  </div>
);

function inspectorImageError(
  side: "old" | "new",
  file: { status: FileStatus } | undefined,
): string {
  if (file?.status === "added" && side === "old") return "This file did not exist at base.";
  if (file?.status === "deleted" && side === "new") return "This file did not exist at head.";
  return "Could not load this image.";
}

function inspectorErrorMessage(
  cause: unknown,
  inspector: { mode: "file" | "blame"; side: "old" | "new" },
  file: { status: FileStatus } | undefined,
): string {
  // Static hosts return an HTML 404; this repo's `startStaticSite` returns JSON `{ error: "not found" }`.
  if (
    cause instanceof ApiFetchError &&
    cause.status === 404 &&
    (!cause.structured || cause.message === "not found")
  ) {
    if (file?.status === "added" && inspector.side === "old") {
      return "This file did not exist at base.";
    }
    if (file?.status === "deleted" && inspector.side === "new") {
      return "This file did not exist at head.";
    }
    return inspector.mode === "blame"
      ? "Blame is not included for this file in this export."
      : "This file is not included in this export.";
  }
  return cause instanceof Error ? cause.message : String(cause);
}
