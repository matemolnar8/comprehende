import type { SelectedLineRange } from "@pierre/diffs";
import type { Element, ElementContent } from "hast";
import { toJsxRuntime, type Components } from "hast-util-to-jsx-runtime";
import { PlusIcon } from "lucide-react";
import {
  createContext,
  Fragment,
  useCallback,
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
import {
  PierreSnippet,
  PierreSnippetDiff,
  SplitResizeHandle,
  type SnippetCommentContext,
} from "../PierreDiff.tsx";
import type { LetteredNote } from "../lib/focus.ts";
import type { GroupFile } from "../lib/group-files.ts";
import { useImage, useViewportPriority } from "../lib/image-loader.ts";
import {
  cellPins,
  codeLineSpan,
  markdownLineTarget,
  partitionCodePins,
  patchChanges,
  patchSpans,
  rangeOverlapsDraft,
  rowGap,
  rowsInSpans,
  sliceOwnsLine,
  tableDraftRowIndex,
  tableRowPins,
  type CellPins,
  type MdCell,
  type MdContainer,
  type MdRow,
  type MdTableRow,
} from "../lib/markdown-diff.ts";
import MarkdownWorker from "../lib/markdown.worker.ts?worker";
import type { MarkdownJob, MarkdownReply, MarkdownRequest } from "../lib/markdown.worker.ts";
import { movedMarkLabel, type MovedMark } from "../lib/relocation.ts";
import {
  lineCommentsOn,
  lineRangeLabel,
  lineTargetFromRange,
  useReviewComments,
  type LineTarget,
} from "../lib/review-comments.ts";
import type { FileComment } from "../lib/source-display.ts";
import { setMarkdownView, useMarkdownView } from "../lib/theme.ts";
import { Segmented, SegmentedItem } from "@/components/ui/segmented.tsx";
import { Tip, Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip.tsx";
import { cn } from "@/lib/utils.ts";
import { CommentPin, HunkGap, NotePin } from "./NotePin.tsx";
import { HintWithKey } from "./Kicker.tsx";
import { MovedChip } from "./MovedChip.tsx";
import { CommentThread } from "./YourComments.tsx";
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
  keepPrevious = false,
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
  if (key === undefined || loaded === undefined) return undefined;
  if (loaded.key === key) return loaded.rows;
  return keepPrevious ? loaded.rows : undefined;
}

export const useMarkdownRows = (file: GroupFile, active: boolean) =>
  useRowsJob(
    active ? file : undefined,
    (target) => {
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
    },
    true,
  );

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

export type MarkdownDraft = { target: LineTarget; body: string };
type DraftUpdater =
  | MarkdownDraft
  | null
  | ((current: MarkdownDraft | null) => MarkdownDraft | null);

/** The hunks of one patch as rendered Markdown: git's lines decide what is red and green. */
export function MarkdownDiff(props: {
  path: string;
  oldPath?: string;
  rows: readonly MdRow[];
  patch: string;
  /** All visible diff-block patches for this file (when focus cuts slice one file into blocks). */
  siblingPatches?: readonly string[];
  /** Shared draft state lifted to HunkView so focus slices keep one active composer and Shift+click works across them. */
  draft?: MarkdownDraft | null;
  onDraftChange?: (next: DraftUpdater) => void;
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
    siblingPatches,
    draft: controlledDraft,
    onDraftChange,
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
  const allSpans = useMemo(
    () => (siblingPatches === undefined ? spans : siblingPatches.flatMap(patchSpans)),
    [siblingPatches, spans],
  );
  const rows = useMemo(() => rowsInSpans(props.rows, spans), [props.rows, spans]);
  const { comments: allYours } = useReviewComments();
  const yours = useMemo(
    () => lineCommentsOn(allYours, { path, oldPath }),
    [allYours, oldPath, path],
  );
  const [localDraft, setLocalDraft] = useState<MarkdownDraft | null>(null);
  const controlled = onDraftChange !== undefined;
  const activeDraft = controlled ? (controlledDraft ?? null) : localDraft;
  const setDraftState = controlled ? onDraftChange : setLocalDraft;
  useEffect(() => {
    if (!controlled) setLocalDraft(null);
  }, [controlled, path]);
  const draft = activeDraft?.target ?? null;
  const draftBody = activeDraft?.body ?? "";
  const onSelectBlock = useCallback(
    (side: FileSide, start: number, end: number, shiftKey: boolean) => {
      setDraftState((current) => {
        const sidePath = side === "old" ? (oldPath ?? path) : path;
        const extending =
          shiftKey &&
          current !== null &&
          current.target.side === side &&
          current.target.path === sidePath;
        const target = markdownLineTarget(
          { path, oldPath },
          side,
          start,
          end,
          extending ? current.target : null,
        );
        return { target, body: extending ? current.body : "" };
      });
    },
    [oldPath, path, setDraftState],
  );
  const onSelectSnippetRange = useCallback(
    (range: SelectedLineRange) =>
      setDraftState({ target: lineTargetFromRange({ path, oldPath }, range), body: "" }),
    [oldPath, path, setDraftState],
  );
  const onDraftBodyChange = useCallback(
    (body: string) => setDraftState((current) => (current === null ? null : { ...current, body })),
    [setDraftState],
  );
  const onDone = useCallback(() => setDraftState(null), [setDraftState]);
  const ownsLine = useCallback(
    (side: FileSide, line: number, unitStart: number, unitEnd: number) =>
      sliceOwnsLine(spans, allSpans, side, line, unitStart, unitEnd),
    [allSpans, spans],
  );
  const pins = useMemo(
    () => cellPins(rows, spans, { notes, comments, yours, moves }, allSpans),
    [allSpans, comments, moves, notes, rows, spans, yours],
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

  const renderCell = (
    item: MdCell,
    tone: Tone,
    side: FileSide,
    itemPins = pins.get(item),
    contextOld?: MdCell,
  ) => (
    <Cell
      key={`${side}:${tone}:${item.unit.index}`}
      cell={item}
      contextOld={contextOld}
      side={side}
      tone={tone}
      wash={!(added && tone === "add")}
      wrap={wrap}
      path={path}
      oldPath={oldPath}
      origin={origins[side]}
      pins={itemPins}
      draft={draft}
      draftBody={draftBody}
      onDraftBodyChange={onDraftBodyChange}
      ownsLine={ownsLine}
      onComment={onSelectBlock}
      onSnippetComment={onSelectSnippetRange}
      onDone={onDone}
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
          side="new"
          split={twoSided}
          tone="context"
          wash
          wrap={wrap}
          path={path}
          oldPath={oldPath}
          origin={origins.new}
          pins={bothPins(row)}
          draft={draft}
          draftBody={draftBody}
          onDraftBodyChange={onDraftBodyChange}
          ownsLine={ownsLine}
          onComment={onSelectBlock}
          onSnippetComment={onSelectSnippetRange}
          onDone={onDone}
          focusCommentId={focusCommentId}
        />
      );
    }
    if (row.kind === "context") {
      const mergedPins = bothPins(row);
      // A block that renders as nothing and did not change has nothing to show but a pin.
      if (row.new.unit.silent === true && !mergedPins) return null;
      if (twoSided) {
        return renderSplitColumns(
          renderCell(row.old, "context", "old"),
          renderCell(row.new, "context", "new"),
        );
      }
      return renderCell(row.new, "context", "new", mergedPins, row.old);
    }
    const oldCells = row.old.map((item) => renderCell(item, "del", "old"));
    const newCells = row.new.map((item) => renderCell(item, "add", "new"));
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
            side={side}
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

type TableSection = {
  tag: "thead" | "tbody";
  rows: { element: Element; line: MdTableRow; index: number }[];
};

function extractTableParts(
  nodes: readonly ElementContent[],
  tableRows: readonly MdTableRow[] | undefined,
): { sections: TableSection[]; colCount: number } | undefined {
  if (tableRows === undefined || tableRows.length === 0 || nodes.length !== 1) return undefined;
  const table = nodes[0];
  if (table?.type !== "element" || table.tagName !== "table") return undefined;
  const sections: TableSection[] = [];
  let index = 0;
  let colCount = 1;
  for (const child of table.children) {
    if (child.type !== "element" || (child.tagName !== "thead" && child.tagName !== "tbody")) {
      continue;
    }
    const rows: TableSection["rows"] = [];
    for (const tr of child.children) {
      if (tr.type !== "element" || tr.tagName !== "tr") continue;
      const line = tableRows[index];
      if (line === undefined) return undefined;
      const cells = tr.children.filter((node) => node.type === "element").length;
      if (cells > colCount) colCount = cells;
      rows.push({ element: tr, line, index });
      index += 1;
    }
    if (rows.length > 0) sections.push({ tag: child.tagName, rows });
  }
  return index === tableRows.length ? { sections, colCount } : undefined;
}

const NOOP = () => undefined;

function Cell({
  cell,
  codeBefore,
  contextOld,
  side,
  split = false,
  tone,
  wash,
  wrap,
  path,
  oldPath,
  origin,
  pins,
  draft = null,
  draftBody,
  onDraftBodyChange,
  ownsLine,
  onComment,
  onSnippetComment,
  onDone = NOOP,
  focusCommentId,
}: {
  cell: MdCell;
  codeBefore?: MdCell;
  /** The base-side cell when a context row is rendered once in unified view. */
  contextOld?: MdCell;
  side: FileSide;
  split?: boolean;
  tone: Tone;
  wash: boolean;
  wrap: boolean;
  path: string;
  oldPath?: string;
  origin: Origin;
  pins: CellPins | undefined;
  draft?: LineTarget | null;
  draftBody?: string;
  onDraftBodyChange?: (body: string) => void;
  ownsLine?: (side: FileSide, line: number, unitStart: number, unitEnd: number) => boolean;
  onComment?: (side: FileSide, start: number, end: number, shiftKey: boolean) => void;
  onSnippetComment?: (range: SelectedLineRange) => void;
  onDone?: () => void;
  focusCommentId?: string;
}) {
  const canComment = onComment !== undefined;
  const code = cell.unit.code;
  const isCode = code !== undefined;
  const codeSpan = useMemo(
    () => (code ? codeLineSpan(code, cell.unit.end) : undefined),
    [cell.unit.end, code],
  );
  const beforeCodeSpan = useMemo(
    () =>
      codeBefore?.unit.code ? codeLineSpan(codeBefore.unit.code, codeBefore.unit.end) : undefined,
    [codeBefore?.unit.code, codeBefore?.unit.end],
  );
  const snippetCommentable =
    canComment &&
    onSnippetComment !== undefined &&
    isCode &&
    (codeBefore?.unit.code !== undefined || codeSpan !== undefined);

  const tableParts = useMemo(
    () => (canComment && !isCode ? extractTableParts(cell.nodes, cell.unit.tableRows) : undefined),
    [canComment, cell.nodes, cell.unit.tableRows, isCode],
  );
  const tableOwnsGutter = tableParts !== undefined && cell.unit.containers.length === 0;

  const partitionedCode = useMemo(
    () =>
      snippetCommentable && code !== undefined
        ? partitionCodePins({
            code,
            unitEnd: cell.unit.end,
            side,
            pins,
            beforeCode: codeBefore?.unit.code,
            beforeUnitEnd: codeBefore?.unit.end,
            contextOldCode: contextOld?.unit.code,
            contextOldUnitEnd: contextOld?.unit.end,
          })
        : undefined,
    [
      cell.unit.end,
      code,
      codeBefore?.unit.code,
      codeBefore?.unit.end,
      contextOld?.unit.code,
      contextOld?.unit.end,
      pins,
      side,
      snippetCommentable,
    ],
  );

  const snippetCommenting = useMemo<SnippetCommentContext | undefined>(() => {
    if (!snippetCommentable || partitionedCode === undefined || onSnippetComment === undefined) {
      return undefined;
    }
    const spans =
      codeBefore?.unit.code !== undefined
        ? { old: beforeCodeSpan, new: codeSpan }
        : side === "old"
          ? { old: codeSpan }
          : { new: codeSpan };
    const draftInThisSlice =
      draft !== null &&
      (ownsLine === undefined ||
        ownsLine(
          draft.side,
          draft.end,
          draft.side === "old" && codeBefore !== undefined
            ? codeBefore.unit.start
            : cell.unit.start,
          draft.side === "old" && codeBefore !== undefined ? codeBefore.unit.end : cell.unit.end,
        ));
    return {
      pins: partitionedCode.inside,
      draft: draftInThisSlice ? draft : null,
      draftBody,
      onDraftBodyChange,
      spans,
      onComment: onSnippetComment,
      onDone,
      focusCommentId,
    };
  }, [
    beforeCodeSpan,
    cell.unit.end,
    cell.unit.start,
    codeBefore,
    codeSpan,
    draft,
    draftBody,
    focusCommentId,
    onDone,
    onDraftBodyChange,
    onSnippetComment,
    ownsLine,
    partitionedCode,
    side,
    snippetCommentable,
  ]);

  const draftInSnippet = useMemo(() => {
    if (snippetCommenting === undefined || snippetCommenting.draft === null) return false;
    const span = snippetCommenting.spans[snippetCommenting.draft.side];
    return (
      span !== undefined &&
      snippetCommenting.draft.end >= span.start &&
      snippetCommenting.draft.end <= span.end
    );
  }, [snippetCommenting]);

  const content = useMemo(
    () => (isCode || tableParts !== undefined ? null : rendered(cell.nodes)),
    [cell.nodes, isCode, tableParts],
  );
  const lines = useMemo(() => (cell.source ? rendered(cell.source) : null), [cell.source]);

  const cellTarget = useMemo(
    () => markdownLineTarget({ path, oldPath }, side, cell.unit.start, cell.unit.end),
    [cell.unit.end, cell.unit.start, oldPath, path, side],
  );
  const showCellButton =
    canComment && tableParts === undefined && (!snippetCommentable || cell.source !== undefined);
  const draftOnCell =
    canComment &&
    tableParts === undefined &&
    !draftInSnippet &&
    draft !== null &&
    ((draft.side === side &&
      draft.end >= cell.unit.start &&
      draft.end <= cell.unit.end &&
      (ownsLine === undefined || ownsLine(side, draft.end, cell.unit.start, cell.unit.end))) ||
      (contextOld !== undefined &&
        draft.side === "old" &&
        draft.end >= contextOld.unit.start &&
        draft.end <= contextOld.unit.end &&
        (ownsLine === undefined ||
          ownsLine("old", draft.end, contextOld.unit.start, contextOld.unit.end))));
  const cellSelected =
    canComment &&
    tableParts === undefined &&
    !draftInSnippet &&
    (rangeOverlapsDraft(draft, side, cell.unit.start, cell.unit.end) ||
      (codeBefore !== undefined &&
        rangeOverlapsDraft(draft, "old", codeBefore.unit.start, codeBefore.unit.end)) ||
      (contextOld !== undefined &&
        rangeOverlapsDraft(draft, "old", contextOld.unit.start, contextOld.unit.end)));

  const cellPinsToRender = partitionedCode ? partitionedCode.outside : pins;
  const lineAttr =
    cell.unit.start === cell.unit.end
      ? String(cell.unit.start)
      : `${cell.unit.start}-${cell.unit.end}`;

  const inner =
    code !== undefined ? (
      <div className={styles.code}>
        {codeBefore?.unit.code ? (
          <PierreSnippetDiff
            before={codeBefore.unit.code}
            after={code}
            split={split}
            wrap={wrap}
            commenting={snippetCommenting}
          />
        ) : (
          <PierreSnippet
            code={code}
            wrap={wrap}
            side={side}
            plainNumbers={tone === "context" || cell.moved}
            commenting={snippetCommenting}
          />
        )}
      </div>
    ) : tableParts !== undefined && onComment !== undefined ? (
      <TableDiff
        parts={tableParts}
        tableRows={cell.unit.tableRows!}
        oldTableRows={contextOld?.unit.tableRows}
        unitStart={cell.unit.start}
        unitEnd={cell.unit.end}
        side={side}
        path={path}
        oldPath={oldPath}
        tone={tone}
        moved={cell.moved}
        ownsGutter={tableOwnsGutter}
        pins={pins}
        draft={draft}
        draftBody={draftBody}
        onDraftBodyChange={onDraftBodyChange}
        ownsLine={ownsLine}
        onComment={onComment}
        onDone={onDone}
        focusCommentId={focusCommentId}
      />
    ) : (
      content
    );

  return (
    <div
      data-md-tone={tone}
      data-md-side={side}
      data-md-lines={lineAttr}
      data-md-selected={cellSelected ? "" : undefined}
      className={cn(
        "group/md-cell flex border-l-[3px] pr-4",
        // The sign sits on the first text line of the block, at any heading size. A code block
        // has no text line of its own, so there the sign sits at the top.
        isCode ? "items-start" : "items-baseline",
        cell.unit.containers.length > 0 ? "py-0.5" : "py-1.5",
        cellToneClass(tone, cell.moved, wash),
        cellSelected && styles.selected,
      )}
    >
      {tableOwnsGutter ? null : (
        <div
          className={cn(
            "relative flex w-7 shrink-0 items-center justify-center font-mono text-xs select-none",
            showCellButton &&
              "pointer-coarse:w-11 pointer-coarse:justify-between pointer-coarse:px-1",
            isCode && "pt-2",
            signToneClass(tone, cell.moved),
          )}
        >
          <span aria-hidden className="pointer-coarse:w-3 pointer-coarse:text-center">
            {SIGN[tone] ?? "\u00a0"}
          </span>
          {showCellButton ? (
            <LineCommentButton
              target={cellTarget}
              active={cellSelected}
              onClick={(shiftKey) => onComment(side, cell.unit.start, cell.unit.end, shiftKey)}
              className={cn(
                "pointer-fine:absolute pointer-fine:inset-0 pointer-fine:z-[1] pointer-fine:m-auto",
                !cellSelected &&
                  "pointer-fine:opacity-0 pointer-fine:group-hover/md-cell:opacity-100 pointer-fine:focus-visible:opacity-100",
              )}
            />
          ) : null}
        </div>
      )}
      <div className="min-w-0 flex-1">
        {cellPinsToRender?.moved ? (
          <div className={cn("pb-1", tableOwnsGutter && "pl-7")}>
            <MovedChip label={movedMarkLabel(path, cellPinsToRender.moved)} />
          </div>
        ) : null}
        <OriginContext value={origin}>
          <div className={styles.prose} data-wrap={wrap ? "" : undefined}>
            {cell.unit.containers.reduceRight<ReactNode>(inContainer, inner)}
            {lines ? (
              <div data-source className={cn(tableOwnsGutter && "pl-7")}>
                {lines}
              </div>
            ) : null}
          </div>
        </OriginContext>
        {tableParts === undefined ? (
          <PinStack
            pins={cellPinsToRender}
            target={draftOnCell && draft !== null ? draft : cellTarget}
            composing={draftOnCell}
            draftBody={draftBody}
            onDraftBodyChange={onDraftBodyChange}
            onDone={onDone}
            focusCommentId={focusCommentId}
            threadClassName="mt-1"
          />
        ) : null}
      </div>
    </div>
  );
}

function TableDiff({
  parts,
  tableRows,
  oldTableRows,
  unitStart,
  unitEnd,
  side,
  path,
  oldPath,
  tone,
  moved,
  ownsGutter,
  pins,
  draft,
  draftBody,
  onDraftBodyChange,
  ownsLine,
  onComment,
  onDone,
  focusCommentId,
}: {
  parts: { sections: TableSection[]; colCount: number };
  tableRows: readonly MdTableRow[];
  oldTableRows?: readonly MdTableRow[];
  unitStart: number;
  unitEnd: number;
  side: FileSide;
  path: string;
  oldPath?: string;
  tone: Tone;
  moved: boolean;
  ownsGutter: boolean;
  pins: CellPins | undefined;
  draft: LineTarget | null;
  draftBody?: string;
  onDraftBodyChange?: (body: string) => void;
  ownsLine?: (side: FileSide, line: number, unitStart: number, unitEnd: number) => boolean;
  onComment: (side: FileSide, start: number, end: number, shiftKey: boolean) => void;
  onDone: () => void;
  focusCommentId?: string;
}) {
  const byRow = useMemo(
    () => tableRowPins(tableRows, pins, oldTableRows),
    [oldTableRows, pins, tableRows],
  );
  const draftRowIndex = useMemo(() => {
    const direct = tableDraftRowIndex(tableRows, side, draft, unitStart, unitEnd);
    if (direct !== undefined && draft !== null) {
      return ownsLine === undefined || ownsLine(side, draft.end, unitStart, unitEnd)
        ? direct
        : undefined;
    }
    if (
      oldTableRows !== undefined &&
      oldTableRows.length === tableRows.length &&
      draft?.side === "old"
    ) {
      const first = oldTableRows[0];
      const last = oldTableRows.at(-1);
      if (first && last) {
        const oldIdx = tableDraftRowIndex(oldTableRows, "old", draft, first.start, last.end);
        if (oldIdx !== undefined) {
          return ownsLine === undefined || ownsLine("old", draft.end, first.start, last.end)
            ? oldIdx
            : undefined;
        }
      }
    }
    return undefined;
  }, [draft, oldTableRows, ownsLine, side, tableRows, unitEnd, unitStart]);

  const renderedSections = useMemo(
    () =>
      parts.sections.map((section) => ({
        tag: section.tag,
        rows: section.rows.map((row) => ({
          ...row,
          // Drop formatting whitespace text nodes so they are never placed directly inside `<tr>`.
          cells: rendered(
            row.element.children.filter((child): child is Element => child.type === "element"),
          ),
        })),
      })),
    [parts.sections],
  );

  const hasAnyAnnotation =
    draftRowIndex !== undefined ||
    byRow.some(
      (entry) => entry.notes.length > 0 || entry.comments.length > 0 || entry.yours.length > 0,
    );

  return (
    <div className={styles.tableWrap}>
      <table className={cn(hasAnyAnnotation && "min-w-full")}>
        {renderedSections.map((section) => {
          const Section = section.tag;
          return (
            <Section key={section.tag}>
              {section.rows.map((row) => {
                const rowTarget = markdownLineTarget(
                  { path, oldPath },
                  side,
                  row.line.start,
                  row.line.end,
                );
                const oldRow = oldTableRows?.[row.index];
                const selected =
                  rangeOverlapsDraft(draft, side, row.line.start, row.line.end) ||
                  (oldRow !== undefined &&
                    rangeOverlapsDraft(draft, "old", oldRow.start, oldRow.end));
                const rowPins = byRow[row.index];
                const composingHere = draftRowIndex === row.index;
                const hasAnnotations =
                  composingHere ||
                  (rowPins !== undefined &&
                    (rowPins.notes.length > 0 ||
                      rowPins.comments.length > 0 ||
                      rowPins.yours.length > 0));
                const lineAttr =
                  row.line.start === row.line.end
                    ? String(row.line.start)
                    : `${row.line.start}-${row.line.end}`;
                return (
                  <Fragment key={row.index}>
                    <tr
                      className="group/md-row"
                      data-md-side={side}
                      data-md-row-lines={lineAttr}
                      data-md-selected={selected ? "" : undefined}
                    >
                      <td data-md-row-gutter={ownsGutter ? "owns" : "nested"}>
                        <div
                          className={cn(
                            "relative flex items-center justify-center font-mono text-xs font-normal select-none",
                            ownsGutter && "pointer-coarse:justify-between pointer-coarse:px-1",
                            signToneClass(tone, moved),
                          )}
                        >
                          {ownsGutter ? (
                            <span
                              aria-hidden
                              className="pointer-coarse:w-3 pointer-coarse:text-center"
                            >
                              {row.index === 0 ? (SIGN[tone] ?? "\u00a0") : "\u00a0"}
                            </span>
                          ) : null}
                          <LineCommentButton
                            target={rowTarget}
                            active={selected}
                            onClick={(shiftKey) =>
                              onComment(side, row.line.start, row.line.end, shiftKey)
                            }
                            className={cn(
                              ownsGutter &&
                                "pointer-fine:absolute pointer-fine:inset-0 pointer-fine:z-[1] pointer-fine:m-auto",
                              !selected &&
                                "pointer-fine:opacity-0 pointer-fine:group-hover/md-row:opacity-100 pointer-fine:focus-visible:opacity-100",
                            )}
                          />
                        </div>
                      </td>
                      {row.cells}
                    </tr>
                    {hasAnnotations ? (
                      <tr data-md-comment-row="">
                        <td data-md-row-gutter={ownsGutter ? "owns" : "nested"} aria-hidden />
                        <td data-md-comment-cell="" colSpan={parts.colCount}>
                          <div className="max-w-[52rem]">
                            <PinStack
                              pins={rowPins}
                              target={composingHere && draft !== null ? draft : rowTarget}
                              composing={composingHere}
                              draftBody={draftBody}
                              onDraftBodyChange={onDraftBodyChange}
                              onDone={onDone}
                              focusCommentId={focusCommentId}
                            />
                          </div>
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </Section>
          );
        })}
      </table>
    </div>
  );
}

function PinStack({
  pins,
  target,
  composing,
  draftBody,
  onDraftBodyChange,
  onDone,
  focusCommentId,
  threadClassName,
}: {
  pins: CellPins | undefined;
  target: LineTarget;
  composing: boolean;
  draftBody?: string;
  onDraftBodyChange?: (body: string) => void;
  onDone: () => void;
  focusCommentId?: string;
  threadClassName?: string;
}) {
  return (
    <>
      {pins?.notes.length ? <NotePin notes={pins.notes} /> : null}
      {pins?.comments.length ? (
        <CommentPin comments={pins.comments} focusId={focusCommentId} />
      ) : null}
      <CommentThread
        target={target}
        comments={pins?.yours ?? []}
        composing={composing}
        draftBody={draftBody}
        onDraftBodyChange={onDraftBodyChange}
        onDone={onDone}
        className={threadClassName}
        showLine
      />
    </>
  );
}

function LineCommentButton({
  target,
  active,
  onClick,
  className,
}: {
  target: Pick<LineTarget, "side" | "start" | "end">;
  active: boolean;
  onClick: (shiftKey: boolean) => void;
  className?: string;
}) {
  const label = `Comment on ${lineRangeLabel(target, false)}`;
  return (
    <Tip label={`${label} (Shift+click for range)`}>
      <button
        type="button"
        data-md-comment-btn=""
        aria-label={label}
        onClick={(event) => onClick(event.shiftKey)}
        className={cn(
          "relative flex size-5 items-center justify-center rounded transition-opacity focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
          "after:absolute after:-inset-1.5 pointer-coarse:after:-inset-2.5",
          active
            ? "bg-primary text-primary-foreground opacity-100 shadow-xs"
            : "bg-primary text-primary-foreground shadow-xs hover:bg-primary/90 pointer-coarse:border pointer-coarse:border-border pointer-coarse:bg-card pointer-coarse:text-muted-foreground pointer-coarse:shadow-none",
          className,
        )}
      >
        <PlusIcon aria-hidden className="size-3.5 stroke-[2.25]" />
      </button>
    </Tip>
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

function cssDimension(value: number | string | undefined): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value === "number") return `${value}px`;
  const trimmed = value.trim();
  return /^\d+(\.\d+)?$/.test(trimmed) ? `${trimmed}px` : trimmed || undefined;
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
  const [slotNode, setSlotNode] = useState<HTMLElement | null>(null);
  const priority = useViewportPriority(slotNode);
  const repoImage = useImage(target?.path !== undefined ? target.url : undefined, priority);
  if (!target || failed === target.url || repoImage === "error") {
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
  if (target.path !== undefined && repoImage === undefined) {
    return (
      <span
        ref={setSlotNode}
        aria-hidden
        className="inline-block"
        style={{ width: cssDimension(props.width), height: cssDimension(props.height) }}
      />
    );
  }
  const src =
    target.path !== undefined && typeof repoImage === "object" ? repoImage.src : target.url;
  return (
    <img
      ref={target.path !== undefined ? setSlotNode : undefined}
      src={src}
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
