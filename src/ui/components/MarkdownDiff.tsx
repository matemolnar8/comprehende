import type { ElementContent } from "hast";
import { toJsxRuntime, type Components } from "hast-util-to-jsx-runtime";
import {
  createContext,
  Fragment,
  useContext,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
} from "react";
import { Fragment as JsxFragment, jsx, jsxs } from "react/jsx-runtime";
import { defaultUrlTransform } from "react-markdown";
import { repositoryPath } from "../../api/markdown.ts";
import type { FileSide } from "../../api/types.ts";
import { fetchFile, resourceHref } from "../api.ts";
import { PierreSnippet, PierreSnippetDiff, SplitResizeHandle } from "../PierreDiff.tsx";
import type { LetteredNote } from "../lib/focus.ts";
import type { GroupFile } from "../lib/group-files.ts";
import {
  cellPins,
  patchChanges,
  patchSpans,
  rowGap,
  rowsInSpans,
  type CellPins,
  type MdCell,
  type MdContainer,
  type MdRow,
} from "../lib/markdown-diff.ts";
import MarkdownWorker from "../lib/markdown.worker.ts?worker";
import type { MarkdownJob, MarkdownReply, MarkdownRequest } from "../lib/markdown.worker.ts";
import { movedMarkLabel, type MovedMark } from "../lib/relocation.ts";
import { lineCommentsOn, useReviewComments } from "../lib/review-comments.ts";
import type { FileComment } from "../lib/source-display.ts";
import { setMarkdownView, useMarkdownView } from "../lib/theme.ts";
import { Segmented, SegmentedItem } from "@/components/ui/segmented.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip.tsx";
import { cn } from "@/lib/utils.ts";
import { CommentPin, HunkGap, NotePin } from "./NotePin.tsx";
import { HintWithKey } from "./Kicker.tsx";
import { MovedChip } from "./MovedChip.tsx";
import { YourComment } from "./YourComments.tsx";
import styles from "./MarkdownDiff.module.css";

let mdWorker: Worker | undefined;
let mdNextId = 0;
const mdWaiting = new Map<number, (rows: MdRow[] | null) => void>();

function markdownRowsJob(job: MarkdownJob): Promise<MdRow[] | null> {
  const request: MarkdownRequest = { id: mdNextId++, job };
  return new Promise((resolve) => {
    try {
      if (!mdWorker) {
        const started = new MarkdownWorker();
        started.addEventListener("message", (event: MessageEvent<MarkdownReply>) => {
          mdWaiting.get(event.data.id)?.(event.data.rows);
          mdWaiting.delete(event.data.id);
        });
        started.addEventListener("error", (event) => {
          console.error(event);
          started.terminate();
          mdWorker = undefined;
          for (const settle of mdWaiting.values()) settle(null);
          mdWaiting.clear();
        });
        mdWorker = started;
      }
      mdWaiting.set(request.id, resolve);
      mdWorker.postMessage(request);
    } catch (cause: unknown) {
      console.error(cause);
      mdWaiting.delete(request.id);
      resolve(null);
    }
  });
}

function useRowsJob<K>(
  key: K | undefined,
  load: (input: K) => Promise<MdRow[] | null>,
): MdRow[] | null | undefined {
  const [loaded, setLoaded] = useState<{ key: K; rows: MdRow[] | null }>();
  useEffect(() => {
    if (key === undefined) return;
    let cancelled = false;
    void load(key).then((rows) => {
      if (!cancelled) setLoaded({ key, rows });
    });
    return () => {
      cancelled = true;
    };
  }, [key]);
  return loaded !== undefined && loaded.key === key ? loaded.rows : undefined;
}

export const useMarkdownRows = (file: GroupFile, active: boolean) =>
  useRowsJob(active ? file : undefined, (target) => {
    const loadSide = (name: FileSide, missingStatus: GroupFile["status"]) =>
      target.status === missingStatus
        ? Promise.resolve(undefined)
        : fetchFile(target.path, name).then((response) => response.content);
    return Promise.all([loadSide("old", "added"), loadSide("new", "deleted")])
      .then(([oldText, newText]) =>
        markdownRowsJob({ kind: "diff", old: oldText, new: newText, hunks: target.hunks }),
      )
      .catch((cause: unknown) => {
        console.error(cause);
        return null;
      });
  });

export const useMarkdownFileRows = (source: string | undefined) =>
  useRowsJob(source, (text) => markdownRowsJob({ kind: "file", source: text }));

/** One choice for every Markdown file. Each copy shows and sets the same shared view. */
export function MarkdownViewControl({ size }: { size?: "sm" }) {
  const view = useMarkdownView();
  return (
    <Segmented label="Markdown view" size={size}>
      {(
        [
          ["rendered", "Rendered", "Read the file as rendered Markdown"],
          ["source", "Source", "Read the file as source lines"],
        ] as const
      ).map(([id, label, text]) => (
        <SegmentedItem
          key={id}
          active={view === id}
          onClick={() => setMarkdownView(id)}
          hint={<HintWithKey text={text} shortcut="m" />}
        >
          {label}
        </SegmentedItem>
      ))}
    </Segmented>
  );
}

/** Where a block comes from: a path in it is read from that file, on that side of the change. */
type Origin = { path: string; side: FileSide };
type Tone = "context" | "add" | "del";
const OriginContext = createContext<Origin | null>(null);
const TONE: Record<Tone, string> = {
  context: "border-transparent",
  add: "border-[var(--add)] bg-[var(--diff-add-line)] [--md-mark:var(--diff-add-word)]",
  del: "border-[var(--del)] bg-[var(--diff-del-line)] [--md-mark:var(--diff-del-word)]",
};
/** Moved blocks are not new text. They take the slate wash that moved code lines take. */
const MOVED_TONE =
  "border-[var(--moved)] bg-[color-mix(in_srgb,var(--moved)_14%,var(--diff-canvas))]";
const SIGN: Record<Tone, string | null> = { context: null, add: "+", del: "−" };

/** The hunks of one patch as rendered Markdown: git's lines decide what is red and green. */
export function MarkdownDiff(props: {
  path: string;
  oldPath?: string;
  rows: readonly MdRow[];
  patch: string;
  split: boolean;
  wrap: boolean;
  splitRatio: number;
  onSplitRatio: (ratio: number) => void;
  added: boolean;
  comments?: readonly FileComment[];
  moves?: readonly MovedMark[];
  notes?: readonly LetteredNote[];
  focusCommentId?: string;
}) {
  const {
    path,
    oldPath,
    patch,
    split,
    wrap,
    splitRatio,
    added,
    comments,
    moves,
    notes,
    focusCommentId,
  } = props;
  const spans = useMemo(() => patchSpans(patch), [patch]);
  const rows = useMemo(() => rowsInSpans(props.rows, spans), [props.rows, spans]);
  const { comments: allYours } = useReviewComments();
  // The rendered view shows the user's line comments; the Source view's "+" adds them.
  const yours = useMemo(
    () => lineCommentsOn(allYours, { path, oldPath }),
    [allYours, oldPath, path],
  );
  const pins = useMemo(
    () => cellPins(rows, spans, { notes, comments, yours, moves }),
    [comments, moves, notes, rows, spans, yours],
  );
  // Blank lines belong to no block, so a hunk that only changes them has no change row.
  const blankOnly = useMemo(
    () => patchChanges(patch) && rows.every((row) => row.kind === "context"),
    [patch, rows],
  );
  const twoSided = split && rows.some((row) => row.kind !== "change" || row.old.length > 0);
  const origins = useMemo(
    () => ({
      old: { path: oldPath ?? path, side: "old" as const },
      new: { path, side: "new" as const },
    }),
    [oldPath, path],
  );

  const renderCell = (item: MdCell, tone: Tone, itemPins = pins.get(item)) => (
    <Cell
      key={`${tone}:${item.unit.index}`}
      cell={item}
      tone={tone}
      wash={!(added && tone === "add")}
      wrap={wrap}
      path={path}
      origin={origins[tone === "del" ? "old" : "new"]}
      pins={itemPins}
      focusCommentId={focusCommentId}
    />
  );

  // A block that shows once takes the pins of both sides.
  const bothPins = (row: Exclude<MdRow, { kind: "change" }>): CellPins | undefined => {
    const oldPins = pins.get(row.old);
    const newPins = pins.get(row.new);
    if (oldPins && newPins) {
      return {
        notes: [...oldPins.notes, ...newPins.notes],
        comments: [...oldPins.comments, ...newPins.comments],
        yours: [...oldPins.yours, ...newPins.yours],
        moved: oldPins.moved ?? newPins.moved,
      };
    }
    return oldPins ?? newPins;
  };

  const renderSplitColumns = (before: ReactNode, after: ReactNode) => (
    <div className="grid [grid-template-columns:minmax(0,var(--md-left))_minmax(0,var(--md-right))]">
      <div className="min-w-0">{before}</div>
      <div className="min-w-0">{after}</div>
    </div>
  );

  const renderRow = (row: MdRow): ReactNode => {
    if (row.kind === "code") {
      return (
        <Cell
          cell={row.new}
          codeBefore={row.old}
          split={twoSided}
          tone="context"
          wash
          wrap={wrap}
          path={path}
          origin={origins.new}
          pins={bothPins(row)}
          focusCommentId={focusCommentId}
        />
      );
    }
    if (row.kind === "context") {
      const mergedPins = bothPins(row);
      // A block that renders as nothing and did not change has nothing to show but a pin.
      if (row.new.unit.silent === true && !mergedPins) return null;
      if (twoSided) {
        return renderSplitColumns(renderCell(row.old, "context"), renderCell(row.new, "context"));
      }
      return renderCell(row.new, "context", mergedPins);
    }
    const oldCells = row.old.map((item) => renderCell(item, "del"));
    const newCells = row.new.map((item) => renderCell(item, "add"));
    if (twoSided) {
      return renderSplitColumns(oldCells, newCells);
    }
    return (
      <>
        {oldCells}
        {newCells}
      </>
    );
  };

  return (
    <div
      className="relative min-w-0 bg-[var(--diff-canvas)] py-2 text-[var(--diff-fg)]"
      style={
        twoSided
          ? ({
              "--md-left": `${splitRatio}fr`,
              "--md-right": `${1 - splitRatio}fr`,
              "--comprehende-split-left": `${splitRatio}fr`,
              "--comprehende-split-right": `${1 - splitRatio}fr`,
            } as CSSProperties)
          : undefined
      }
    >
      {rows.map((row, index) => {
        const previousRow = rows[index - 1];
        const gap = previousRow !== undefined ? rowGap(previousRow, row) : undefined;
        return (
          <Fragment key={row.kind === "change" ? `r${index}` : `c${row.new.unit.index}`}>
            {gap ? (
              <div className="py-2">
                <HunkGap lines={gap} />
              </div>
            ) : null}
            {renderRow(row)}
          </Fragment>
        );
      })}
      {blankOnly ? (
        <p className="py-1.5 pr-4 pl-[31px] text-xs text-muted-foreground">
          Only blank lines changed.
        </p>
      ) : null}
      {twoSided ? <SplitResizeHandle ratio={splitRatio} onRatio={props.onSplitRatio} /> : null}
    </div>
  );
}

/** One version of a Markdown file, with nothing marked as changed. */
export function MarkdownFile({
  path,
  side,
  rows,
  wrap,
}: {
  path: string;
  side: FileSide;
  rows: readonly MdRow[];
  wrap: boolean;
}) {
  const origin = useMemo(() => ({ path, side }), [path, side]);
  return (
    <div className="min-w-0 bg-[var(--diff-canvas)] py-3 text-[var(--diff-fg)]">
      {rows.map((row) =>
        row.kind === "change" || row.new.unit.silent === true ? null : (
          <Cell
            key={row.new.unit.index}
            cell={row.new}
            tone="context"
            wash
            wrap={wrap}
            path={path}
            origin={origin}
            pins={undefined}
          />
        ),
      )}
    </div>
  );
}

function Cell({
  cell,
  codeBefore,
  split = false,
  tone,
  wash,
  wrap,
  path,
  origin,
  pins,
  focusCommentId,
}: {
  cell: MdCell;
  codeBefore?: MdCell;
  split?: boolean;
  tone: Tone;
  wash: boolean;
  wrap: boolean;
  path: string;
  origin: Origin;
  pins: CellPins | undefined;
  focusCommentId?: string;
}) {
  const code = cell.unit.code;
  const isCode = code !== undefined;
  const content = useMemo(() => (isCode ? null : rendered(cell.nodes)), [cell.nodes, isCode]);
  const lines = useMemo(() => (cell.source ? rendered(cell.source) : null), [cell.source]);
  const inner =
    code === undefined ? (
      content
    ) : (
      <div className={styles.code}>
        {codeBefore?.unit.code ? (
          <PierreSnippetDiff before={codeBefore.unit.code} after={code} split={split} wrap={wrap} />
        ) : (
          <PierreSnippet code={code} wrap={wrap} />
        )}
      </div>
    );
  return (
    <div
      data-md-tone={tone}
      className={cn(
        "flex border-l-[3px] pr-4",
        // The sign sits on the first text line of the block, at any heading size. A code block
        // has no text line of its own, so there the sign sits at the top.
        isCode ? "items-start" : "items-baseline",
        cell.unit.containers.length > 0 ? "py-0.5" : "py-1.5",
        cellToneClass(tone, cell.moved, wash),
      )}
    >
      <span
        aria-hidden
        className={cn(
          "w-7 shrink-0 text-center font-mono text-xs select-none",
          isCode && "pt-2",
          signToneClass(tone, cell.moved),
        )}
      >
        {SIGN[tone]}
      </span>
      <div className="min-w-0 flex-1">
        {pins?.moved ? (
          <div className="pb-1">
            <MovedChip label={movedMarkLabel(path, pins.moved)} />
          </div>
        ) : null}
        <OriginContext value={origin}>
          <div className={styles.prose} data-wrap={wrap ? "" : undefined}>
            {cell.unit.containers.reduceRight<ReactNode>(inContainer, inner)}
            {lines ? <div data-source>{lines}</div> : null}
          </div>
        </OriginContext>
        {pins?.notes.length ? <NotePin notes={pins.notes} /> : null}
        {pins?.comments.length ? (
          <CommentPin comments={pins.comments} focusId={focusCommentId} />
        ) : null}
        {pins?.yours.map((comment) => (
          <YourComment key={comment.id} comment={comment} />
        ))}
      </div>
    </div>
  );
}

function cellToneClass(tone: Tone, moved: boolean, wash: boolean): string {
  if (tone !== "context" && moved) return MOVED_TONE;
  return wash ? TONE[tone] : "border-[var(--add)]";
}

function signToneClass(tone: Tone, moved: boolean): string {
  if (moved) return "text-[var(--moved)]";
  return tone === "add" ? "text-add" : "text-del";
}

/** Says why a link or an image does not open, on hover, on focus, and on a click or a tap. */
function Unopened({ reason, children }: { reason: string; children: ReactElement }) {
  const [open, setOpen] = useState(false);
  return (
    <Tooltip open={open} onOpenChange={setOpen}>
      <TooltipTrigger
        asChild
        onClick={(event) => {
          // A click closes a tooltip. Here the click asks for the reason.
          event.preventDefault();
          setOpen(true);
        }}
      >
        {children}
      </TooltipTrigger>
      <TooltipContent className="max-w-80">{reason}</TooltipContent>
    </Tooltip>
  );
}

function Link({ href = "", children }: { href?: string; children?: ReactNode }) {
  const url = defaultUrlTransform(href);
  if (/^(https?:|mailto:)/i.test(url))
    return (
      <a href={url} target="_blank" rel="noreferrer">
        {children}
      </a>
    );
  const reason = href.startsWith("#")
    ? `This link goes to a heading in this file (${href}). The review does not open it.`
    : `This link goes to ${href} in the repository, not to a web address. The review does not open it.`;
  return (
    <Unopened reason={reason}>
      <span data-link tabIndex={0}>
        {children}
      </span>
    </Unopened>
  );
}

function Picture(props: {
  src?: string;
  alt?: string;
  title?: string;
  width?: number | string;
  height?: number | string;
}) {
  const origin = useContext(OriginContext);
  const target = useMemo(() => {
    if (!props.src) return null;
    if (/^(https?:)?\/\//i.test(props.src))
      return { url: props.src.startsWith("//") ? `https:${props.src}` : props.src };
    const path = origin ? repositoryPath(props.src, origin.path) : undefined;
    return path && origin
      ? { url: resourceHref({ kind: "image", path, side: origin.side }), path }
      : null;
  }, [origin, props.src]);
  // The address that failed, not a flag: another image can take this place in the tree.
  const [failed, setFailed] = useState<string>();
  if (!target || failed === target.url) {
    const reason = target?.path
      ? `The repository has no image at ${target.path} on this side of the change.`
      : `This image did not load: ${props.src ?? "it has no address"}.`;
    return (
      <Unopened reason={reason}>
        <span data-image tabIndex={0}>
          {props.alt || "Image"}
        </span>
      </Unopened>
    );
  }
  return (
    <img
      src={target.url}
      alt={props.alt ?? ""}
      title={props.title}
      width={props.width}
      height={props.height}
      loading="lazy"
      onError={() => setFailed(target.url)}
    />
  );
}

const COMPONENTS: Partial<Components> = {
  a: Link,
  img: Picture,
  // A `<picture>` shows its `<img>`, which takes the path above. A `srcset` would not.
  source: () => null,
  // A diff hides nothing: a closed block could hold the change. The blocks after a `<summary>`
  // are rows of their own, so a click on it has nothing to close.
  details: (props) => <details {...props} open />,
  summary: (props) => <summary {...props} onClick={(event) => event.preventDefault()} />,
};
const rendered = (nodes: ElementContent[]) =>
  toJsxRuntime(
    { type: "root", children: nodes },
    { Fragment: JsxFragment, jsx, jsxs, components: COMPONENTS },
  );

function inContainer(inner: ReactNode, container: MdContainer): ReactNode {
  if (container.kind === "quote") return <blockquote>{inner}</blockquote>;
  const task = container.checked !== null && container.first;
  const item = (
    <li data-rest={container.first ? undefined : ""} data-task={task ? "" : undefined}>
      {task ? <input type="checkbox" checked={container.checked === true} disabled /> : null}
      {inner}
    </li>
  );
  return container.ordered ? <ol start={container.number}>{item}</ol> : <ul>{item}</ul>;
}
