import { diff } from "fast-myers-diff";
import type { Element, ElementContent, Nodes } from "hast";
import { raw } from "hast-util-raw";
import { sanitize } from "hast-util-sanitize";
import type { FootnoteDefinition, FootnoteReference, RootContent } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { toHast, type State } from "mdast-util-to-hast";
import { gfm } from "micromark-extension-gfm";
import type { DiffLine } from "../../schema/types.ts";
import type { LetteredNote } from "./focus.ts";
import type { MovedMark } from "./relocation.ts";
import type { LineComment, LineTarget } from "./review-comments.ts";
import type { FileComment } from "./source-display.ts";

export type MdContainer =
  | {
      kind: "item";
      ordered: boolean;
      number: number;
      checked: boolean | null;
      /** The block that carries the item's bullet. Later blocks of the item only indent. */
      first: boolean;
    }
  | { kind: "quote" };
export type MdCode = {
  lang: string | null;
  value: string;
  /** First 1-based source line of `value` inside the file (past the opening fence, if fenced). */
  startLine: number;
};
/** One row of a GFM table with its 1-based source line span in the Markdown file. */
export type MdTableRow = { start: number; end: number };
/** The smallest block that reads alone: a paragraph, a heading, a code block, a table. */
export type MdUnit = {
  /** Place in the file's unit list. */
  index: number;
  /** First and last source line, 1-based. */
  start: number;
  end: number;
  source: string;
  /** The lists and quotes around the block, outermost first. */
  containers: MdContainer[];
  nodes: ElementContent[];
  /** Set on a code block: its text without the fence, the language, and its first content line. */
  code?: MdCode;
  /** Set on a GFM table: source line span of each row (header first, then body rows). */
  tableRows?: readonly MdTableRow[];
  /**
   * The block renders as nothing: a comment, a link definition, a tag with no text of its own.
   * Its nodes are its source. It shows only where it changed, so a tag in the diff is never lost.
   */
  silent?: true;
};
export type HunkLines = {
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  lines: readonly DiffLine[];
};
/** A character range of a unit's text that differs from the other side. */
export type Mark = { from: number; to: number };
export type MdCell = {
  unit: MdUnit;
  nodes: ElementContent[];
  /** Git found every line of the block on the other side of a move. */
  moved: boolean;
  /**
   * The block's source lines, set when only its markup changed. They show under the rendered
   * block, which looks the same on both sides, with the markup that differs marked.
   */
  source?: ElementContent[];
};
export type MdRow =
  | { kind: "context"; old: MdCell; new: MdCell }
  /** One code block with lines that changed. It reads as a line diff of the two blocks. */
  | { kind: "code"; old: MdCell; new: MdCell }
  | { kind: "change"; old: MdCell[]; new: MdCell[] };
export type CellPins = {
  notes: LetteredNote[];
  comments: FileComment[];
  /** The user's own comments that end on the block's lines. */
  yours: LineComment[];
  moved?: MovedMark;
};

type Side = "old" | "new";
type Span = { from: number; to: number };
type Region = { old: Span; new: Span };
type Token = { text: string; unit: number; from: number; to: number };

const hasRaw = (node: Nodes): boolean =>
  node.type === "raw" || ("children" in node && node.children.some(hasRaw));
/** True when the nodes show text, a picture, or a rule. An empty `<details>` shows nothing. */
const hasContent = (nodes: readonly ElementContent[]): boolean =>
  nodes.some((node) => {
    if (node.type === "text") return node.value.trim() !== "";
    return (
      node.type === "element" &&
      (node.tagName === "img" || node.tagName === "hr" || hasContent(node.children))
    );
  });
const codeBlock = (value: string): Element => ({
  type: "element",
  tagName: "pre",
  properties: {},
  children: [
    { type: "element", tagName: "code", properties: {}, children: [{ type: "text", value }] },
  ],
});
const cellsOf = (row: MdRow, side: Side): readonly MdCell[] =>
  row.kind === "change" ? row[side] : [row[side]];
const nodesText = (nodes: readonly ElementContent[]): string =>
  nodes
    .map((node) => {
      if (node.type === "text") return node.value;
      if (node.type === "element") return nodesText(node.children);
      return "";
    })
    .join("");
const tokenize = (texts: readonly string[]): Token[] =>
  texts.flatMap((text, unit) =>
    [...text.matchAll(/[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu)].map((match) => ({
      text: match[0],
      unit,
      from: match.index,
      to: match.index + match[0].length,
    })),
  );
const isWord = (token: Token) => /^[\p{L}\p{N}_]/u.test(token.text);

/**
 * Each block renders alone, so a number would start at 1 in every block and a definition, which
 * the default handler moves to the end of the page, would vanish. The label ties the two together.
 */
const footnoteMark = (node: FootnoteReference | FootnoteDefinition): Element => ({
  type: "element",
  tagName: "sup",
  properties: {},
  children: [{ type: "text", value: node.label ?? node.identifier }],
});
const footnoteHandlers = {
  footnoteReference: (_: State, node: FootnoteReference) => footnoteMark(node),
  footnoteDefinition: (state: State, node: FootnoteDefinition): ElementContent[] => {
    const mark: ElementContent[] = [footnoteMark(node), { type: "text", value: " " }];
    const [first, ...rest] = state.all(node);
    return first?.type === "element" && first.tagName === "p"
      ? [{ ...first, children: [...mark, ...first.children] }, ...rest]
      : [...mark, ...(first === undefined ? [] : [first, ...rest])];
  },
};

/** Splits a Markdown file into units. Lists and quotes are split into the blocks they hold. */
export function markdownUnits(source: string): MdUnit[] {
  const lines = source.split("\n");
  // Lines of a leading `---` block, or 0. The parser would read its end as a heading rule.
  const fmEnd =
    lines[0]?.trimEnd() === "---"
      ? lines.findIndex((line, index) => index > 0 && /^(---|\.\.\.)\s*$/.test(line)) + 1
      : 0;
  // Blank lines stand in for the front matter, so every line keeps its number.
  const tree = fromMarkdown(lines.map((line, index) => (index < fmEnd ? "" : line)).join("\n"), {
    extensions: [gfm()],
    mdastExtensions: [gfmFromMarkdown()],
  });
  const defs = tree.children.filter((node) => node.type === "definition");
  const units: MdUnit[] = [];
  const push = (
    node: RootContent,
    start: number,
    end: number,
    containers: MdContainer[],
    codeStartLine?: number,
  ) => {
    const text = lines.slice(start - 1, end).join("\n");
    // HTML in the Markdown is parsed into the same tree, then cut down to the tags and attributes
    // GitHub allows: no script, no style, no event handler.
    const hast = toHast(
      // Definitions render as nothing, and let a reference in this block find its target.
      { type: "root", children: [node, ...defs.filter((def) => def !== node)] },
      { allowDangerousHtml: true, handlers: footnoteHandlers },
    );
    const safe = sanitize(hasRaw(hast) ? raw(hast) : hast);
    const rendered = (safe.type === "root" ? safe.children : [safe]).filter(
      (child): child is ElementContent =>
        child.type === "element" || (child.type === "text" && child.value.trim() !== ""),
    );
    const shows = node.type === "html" ? hasContent(rendered) : rendered.length > 0;
    const code =
      node.type === "code"
        ? {
            lang: node.lang ?? null,
            value: node.value,
            startLine:
              codeStartLine ?? codeContentStartLine(lines, start, node.position?.start.column),
          }
        : undefined;
    const tableRows = node.type === "table" ? extractTableRows(node) : undefined;
    units.push({
      index: units.length,
      start,
      end,
      source: text,
      containers,
      ...(shows ? { nodes: rendered } : { nodes: [codeBlock(text)], silent: true }),
      ...(code !== undefined ? { code } : {}),
      ...(tableRows !== undefined ? { tableRows } : {}),
    });
  };
  if (fmEnd > 0) {
    push(
      { type: "code", lang: "yaml", value: lines.slice(1, fmEnd - 1).join("\n") },
      1,
      fmEnd,
      [],
      2,
    );
  }
  const walk = (nodes: readonly RootContent[], containers: MdContainer[]) => {
    for (const node of nodes) {
      const pos = node.position;
      if (pos === undefined) continue;
      if (node.type === "blockquote") {
        walk(node.children, [...containers, { kind: "quote" }]);
      } else if (node.type === "list") {
        node.children.forEach((item, index) => {
          const before = units.length;
          const makeContainer = (): MdContainer => ({
            kind: "item",
            ordered: node.ordered === true,
            number: (node.start ?? 1) + index,
            checked: item.checked ?? null,
            first: units.length === before,
          });
          for (const child of item.children) walk([child], [...containers, makeContainer()]);
          if (units.length === before && item.position) {
            push(
              { type: "paragraph", children: [] },
              item.position.start.line,
              item.position.end.line,
              [...containers, makeContainer()],
            );
          }
        });
      } else {
        push(node, pos.start.line, pos.end.line, containers);
      }
    }
  };
  walk(tree.children, []);
  return units;
}

/** Every block of one version of a file, top to bottom. Nothing in it is a change. */
export const markdownFileRows = (source: string): MdRow[] =>
  markdownUnits(source).map((unit) => {
    const cell = { unit, nodes: unit.nodes, moved: false };
    return { kind: "context", old: cell, new: cell };
  });

/** One run of changed lines: the old lines it removes and the new lines it adds, end exclusive. */
function changeRegions(hunks: readonly HunkLines[]): Region[] {
  const regions: Region[] = [];
  for (const hunk of hunks) {
    // An empty side names the line before it, as git writes it.
    let oldLine = hunk.oldLines === 0 ? hunk.oldStart + 1 : hunk.oldStart;
    let newLine = hunk.newLines === 0 ? hunk.newStart + 1 : hunk.newStart;
    let open: Region | undefined;
    for (const line of hunk.lines) {
      if (line.kind === "ctx") {
        open = undefined;
        oldLine++;
        newLine++;
        continue;
      }
      if (open === undefined) {
        open = { old: { from: oldLine, to: oldLine }, new: { from: newLine, to: newLine } };
        regions.push(open);
      }
      if (line.kind === "del") {
        oldLine++;
        open.old.to = oldLine;
      } else {
        newLine++;
        open.new.to = newLine;
      }
    }
  }
  return regions;
}

/**
 * Where an old line sits on the new side. A removed line covers the lines that replace it. With
 * no replacement it sits between two new lines, at a half step, so it is inside a block only when
 * that block has lines on both sides of it.
 */
function oldLineOnNew(regions: readonly Region[], line: number): Span {
  let shift: number | undefined;
  for (const region of regions) {
    if (line >= region.old.from && line < region.old.to) {
      return region.new.to > region.new.from
        ? { from: region.new.from, to: region.new.to - 1 }
        : { from: region.new.from - 0.5, to: region.new.from - 0.5 };
    }
    if (region.old.to <= line) {
      shift = region.new.to - region.old.to;
    } else {
      shift ??= region.new.from - region.old.from;
      break;
    }
  }
  return { from: line + (shift ?? 0), to: line + (shift ?? 0) };
}

/**
 * The blocks the hunks touch, top to bottom. Git's lines decide what changed: blocks that share a
 * changed line, or lines of one another, are one change row with the old blocks and the new
 * blocks. A block with the same lines on both sides is context.
 */
export function markdownRows(
  oldSource: string | undefined,
  newSource: string | undefined,
  hunks: readonly HunkLines[],
): MdRow[] {
  const regions = changeRegions(hunks);
  const inHunk = (side: Side) => (unit: MdUnit) =>
    hunks.some((hunk) => {
      const start = side === "old" ? hunk.oldStart : hunk.newStart;
      const count = side === "old" ? hunk.oldLines : hunk.newLines;
      return count > 0 && unit.start < start + count && unit.end >= start;
    });
  const moved = { old: new Set<number>(), new: new Set<number>() };
  for (const line of hunks.flatMap((hunk) => hunk.lines)) {
    if (line.moved === undefined) continue;
    if (line.kind === "del" && line.oldNumber !== null) moved.old.add(line.oldNumber);
    else if (line.kind === "add" && line.newNumber !== null) moved.new.add(line.newNumber);
  }
  const items = [
    ...(oldSource ? markdownUnits(oldSource).filter(inHunk("old")) : []).map((unit) => ({
      side: "old" as const,
      unit,
      from: oldLineOnNew(regions, unit.start).from,
      to: oldLineOnNew(regions, unit.end).to,
    })),
    ...(newSource ? markdownUnits(newSource).filter(inHunk("new")) : []).map((unit) => ({
      side: "new" as const,
      unit,
      from: unit.start,
      to: unit.end,
    })),
  ].sort((a, b) => a.from - b.from || a.unit.index - b.unit.index);

  const rows: MdRow[] = [];
  let cluster: typeof items = [];
  let reach = -Infinity;
  const flush = () => {
    const olds = cluster.filter((item) => item.side === "old").map((item) => item.unit);
    const news = cluster.filter((item) => item.side === "new").map((item) => item.unit);
    const [onlyOld] = olds;
    const [onlyNew] = news;
    if (
      olds.length === 1 &&
      news.length === 1 &&
      onlyOld !== undefined &&
      onlyNew !== undefined &&
      onlyOld.source === onlyNew.source
    ) {
      rows.push({
        kind: "context",
        old: { unit: onlyOld, nodes: onlyOld.nodes, moved: false },
        new: { unit: onlyNew, nodes: onlyNew.nodes, moved: false },
      });
    } else if (cluster.length > 0) {
      rows.push(changeRow(olds, news, moved));
    }
    cluster = [];
  };
  for (const item of items) {
    if (item.from > reach) flush();
    cluster.push(item);
    reach = Math.max(reach, item.to);
  }
  flush();
  return rows;
}

function changeRow(
  olds: readonly MdUnit[],
  news: readonly MdUnit[],
  moved: { old: ReadonlySet<number>; new: ReadonlySet<number> },
): MdRow {
  const isMoved = (unit: MdUnit, lines: ReadonlySet<number>) =>
    unit.source
      .split("\n")
      .every((line, index) => line.trim() === "" || lines.has(unit.start + index));
  // A moved block did not change, so it takes no part in the word diff.
  const oldMoved = olds.map((unit) => isMoved(unit, moved.old));
  const newMoved = news.map((unit) => isMoved(unit, moved.new));
  const liveOld = olds.filter((_, index) => !oldMoved[index]);
  const liveNew = news.filter((_, index) => !newMoved[index]);
  const [onlyOld] = olds;
  const [onlyNew] = news;
  if (
    olds.length === 1 &&
    news.length === 1 &&
    liveOld.length === 1 &&
    liveNew.length === 1 &&
    onlyOld?.code !== undefined &&
    onlyNew?.code !== undefined &&
    onlyOld.code.value !== onlyNew.code.value
  ) {
    return {
      kind: "code",
      old: { unit: onlyOld, nodes: onlyOld.nodes, moved: false },
      new: { unit: onlyNew, nodes: onlyNew.nodes, moved: false },
    };
  }
  const words = (units: readonly MdUnit[]) =>
    tokenize(units.map((unit) => nodesText(unit.nodes)))
      .map((token) => token.text)
      .join("\n");
  // Only markup changed, such as a link target or an image path. The rendered blocks would look
  // the same, so each also shows its source, with the markup that differs marked.
  const showSourceDiff =
    liveOld.length > 0 && liveNew.length > 0 && words(liveOld) === words(liveNew);
  const diffText = (unit: MdUnit): string => {
    if (showSourceDiff) return unit.source;
    // A code block reads as code, with no word marks: its lines are added or removed whole.
    return unit.code === undefined ? nodesText(unit.nodes) : "";
  };
  const marks = wordMarks(
    olds.map((unit, index) => (oldMoved[index] ? "" : diffText(unit))),
    news.map((unit, index) => (newMoved[index] ? "" : diffText(unit))),
  );
  const buildCells = (
    units: readonly MdUnit[],
    movedFlags: readonly boolean[],
    sideMarks: Mark[][],
  ): MdCell[] =>
    units.map((unit, index) => {
      if (movedFlags[index]) return { unit, nodes: unit.nodes, moved: true };
      if (!showSourceDiff) {
        return { unit, nodes: markNodes(unit.nodes, sideMarks[index] ?? []), moved: false };
      }
      const markedSource = markNodes([codeBlock(unit.source)], sideMarks[index] ?? []);
      // The nodes of a silent block are its source already.
      return unit.silent
        ? { unit, nodes: markedSource, moved: false }
        : { unit, nodes: unit.nodes, source: markedSource, moved: false };
    });
  return {
    kind: "change",
    old: buildCells(olds, oldMoved, marks.old),
    new: buildCells(news, newMoved, marks.new),
  };
}

/**
 * Word-level marks for the blocks of one change row. The old blocks are compared with the new
 * blocks as one text, so a block has no fixed partner.
 */
export function wordMarks(
  oldTexts: readonly string[],
  newTexts: readonly string[],
): { old: Mark[][]; new: Mark[][] } {
  const oldTokens = tokenize(oldTexts);
  const newTokens = tokenize(newTexts);
  const ids = new Map<string, number>();
  const tokenId = (token: Token) => {
    const known = ids.get(token.text);
    if (known !== undefined) return known;
    ids.set(token.text, ids.size);
    return ids.size - 1;
  };
  // The size of a run of tokens: the letters of its words. A comma or a bracket has no size, so a
  // match of punctuation alone does not count as kept text.
  const wordLengthPrefix = (tokens: readonly Token[]) => {
    const sum = new Uint32Array(tokens.length + 1);
    for (let index = 0; index < tokens.length; index++) {
      const token = tokens[index];
      const wordLen = token !== undefined && isWord(token) ? token.text.length : 0;
      sum[index + 1] = (sum[index] ?? 0) + wordLen;
    }
    return (from: number, to: number) => (sum[to] ?? 0) - (sum[from] ?? 0);
  };
  const oldSize = wordLengthPrefix(oldTokens);
  const newSize = wordLengthPrefix(newTokens);
  const editSize = (edit: { sx: number; ex: number; sy: number; ey: number }) =>
    Math.max(oldSize(edit.sx, edit.ex), newSize(edit.sy, edit.ey));
  // Joins two changes when the text kept between them is no longer than either change. Text that
  // short is most often a chance match inside a rewrite, such as "the" or a comma, and marks that
  // stop for it read as noise. This is the semantic cleanup of diff-match-patch.
  const joined: { sx: number; ex: number; sy: number; ey: number }[] = [];
  for (const [sx, ex, sy, ey] of diff(
    Int32Array.from(oldTokens, tokenId),
    Int32Array.from(newTokens, tokenId),
  )) {
    let edit = { sx, ex, sy, ey };
    for (let last = joined.at(-1); last !== undefined; last = joined.at(-1)) {
      const kept = oldSize(last.ex, edit.sx);
      if (kept > editSize(last) || kept > editSize(edit)) break;
      edit = { sx: last.sx, ex: edit.ex, sy: last.sy, ey: edit.ey };
      joined.pop();
    }
    joined.push(edit);
  }
  const oldChanged = new Uint8Array(oldTokens.length);
  const newChanged = new Uint8Array(newTokens.length);
  for (const edit of joined) {
    oldChanged.fill(1, edit.sx, edit.ex);
    newChanged.fill(1, edit.sy, edit.ey);
  }
  const byUnit = (tokens: readonly Token[], changed: Uint8Array, count: number): Mark[][] =>
    Array.from({ length: count }, (_, unit) => {
      const mine = tokens.flatMap((token, index) =>
        token.unit === unit ? [{ token, changed: changed[index] === 1 }] : [],
      );
      const words = mine.filter((entry) => isWord(entry.token));
      const candidates = words.length > 0 ? words : mine;
      // A block with no word kept is new text. The tint on the block says so, and marks add nothing.
      if (candidates.every((entry) => entry.changed)) return [];
      const marks: (Mark & { last: number })[] = [];
      mine.forEach((entry, index) => {
        if (!entry.changed) return;
        const open = marks.at(-1);
        if (open !== undefined && open.last === index - 1) {
          open.to = entry.token.to;
          open.last = index;
        } else {
          marks.push({ from: entry.token.from, to: entry.token.to, last: index });
        }
      });
      return marks.map(({ from, to }) => ({ from, to }));
    });
  return {
    old: byUnit(oldTokens, oldChanged, oldTexts.length),
    new: byUnit(newTokens, newChanged, newTexts.length),
  };
}

/** Wraps the marked ranges of the nodes' text in `<mark>`. Offsets count text nodes in order. */
export function markNodes(nodes: ElementContent[], marks: readonly Mark[]): ElementContent[] {
  if (marks.length === 0) return nodes;
  let offset = 0;
  const visit = (list: readonly ElementContent[]): ElementContent[] =>
    list.flatMap((node): ElementContent[] => {
      if (node.type === "element") return [{ ...node, children: visit(node.children) }];
      if (node.type !== "text") return [node];
      const start = offset;
      offset += node.value.length;
      // White space between table cells is not text: a mark there would break the table.
      if (node.value.trim() === "") return [node];
      const out: ElementContent[] = [];
      let at = 0;
      for (const mark of marks) {
        const from = Math.max(0, mark.from - start);
        const to = Math.min(node.value.length, mark.to - start);
        if (to <= from) continue;
        if (from > at) out.push({ type: "text", value: node.value.slice(at, from) });
        out.push({
          type: "element",
          tagName: "mark",
          properties: {},
          children: [{ type: "text", value: node.value.slice(from, to) }],
        });
        at = to;
      }
      if (at < node.value.length) out.push({ type: "text", value: node.value.slice(at) });
      return out;
    });
  return visit(nodes);
}

const HEADER = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;

/** The old and new lines of each hunk of a patch, end exclusive. */
export const patchSpans = (patch: string): Region[] =>
  patch.split("\n").flatMap((line) => {
    const match = HEADER.exec(line);
    if (match === null) return [];
    const span = (startText: string | undefined, countText: string | undefined): Span => {
      const from = Number(startText);
      return { from, to: from + (countText === undefined ? 1 : Number(countText)) };
    };
    return [{ old: span(match[1], match[2]), new: span(match[3], match[4]) }];
  });

export const rowsInSpans = (rows: readonly MdRow[], spans: readonly Region[]): MdRow[] =>
  rows.filter((row) =>
    (["old", "new"] as const).some((side) =>
      cellsOf(row, side).some((cell) =>
        spans.some((span) => cell.unit.start < span[side].to && cell.unit.end >= span[side].from),
      ),
    ),
  );

const inRegionList = (list: readonly Region[], side: Side, line: number) =>
  list.some((span) => line >= span[side].from && line < span[side].to);

const lastOverlapInRegions = (
  list: readonly Region[],
  side: Side,
  unitStart: number,
  unitEnd: number,
): number =>
  list.reduce((best, span) => {
    const hi = Math.min(unitEnd, span[side].to - 1);
    return hi >= Math.max(unitStart, span[side].from) ? Math.max(best, hi) : best;
  }, -1);

/**
 * True when a focus slice (`spans`) owns a pin or draft ending at `line` on a block spanning
 * `[unitStart, unitEnd]`. A slice that directly covers `line` owns it; if every visible slice hides
 * `line` (tail of a cut block), only the last visible slice overlapping the block owns it.
 */
export function sliceOwnsLine(
  spans: readonly Region[],
  allSpans: readonly Region[],
  side: Side,
  line: number,
  unitStart: number,
  unitEnd: number,
): boolean {
  if (inRegionList(spans, side, line)) return true;
  if (inRegionList(allSpans, side, line)) return false;
  const overall = lastOverlapInRegions(allSpans, side, unitStart, unitEnd);
  return overall >= 0 && lastOverlapInRegions(spans, side, unitStart, unitEnd) === overall;
}

/**
 * What hangs on each block: the notes and comments pinned to its lines, and the mark of a move
 * that starts in it. A pin on a line between two blocks hangs on the block above it. Notes and PR
 * comments stay strictly inside `spans` (so hidden-lines bars never duplicate them). A user comment
 * on a shown multi-line block whose tail extends past a focus cut still hangs on that block unless
 * another visible cut in `allSpans` already covers its end line.
 */
export function cellPins(
  rows: readonly MdRow[],
  spans: readonly Region[],
  pinned: {
    notes?: readonly LetteredNote[];
    comments?: readonly FileComment[];
    yours?: readonly LineComment[];
    moves?: readonly MovedMark[];
  },
  allSpans: readonly Region[] = spans,
): Map<MdCell, CellPins> {
  const cells = {
    old: rows.flatMap((row) => cellsOf(row, "old")),
    new: rows.flatMap((row) => cellsOf(row, "new")),
  };
  const pins = new Map<MdCell, CellPins>();
  const inSpans = (side: Side, line: number) => inRegionList(spans, side, line);
  const ensureEntry = (cell: MdCell | undefined): CellPins | undefined => {
    if (!cell) return undefined;
    let found = pins.get(cell);
    if (!found) {
      found = { notes: [], comments: [], yours: [] };
      pins.set(cell, found);
    }
    return found;
  };
  const entryAt = (side: Side, line: number) =>
    inSpans(side, line)
      ? ensureEntry(cells[side].findLast((cell) => cell.unit.start <= line) ?? cells[side][0])
      : undefined;
  const userEntryAt = (side: Side, line: number) => {
    const direct = entryAt(side, line);
    if (direct !== undefined) return direct;
    const covering = cells[side].find((cell) => cell.unit.start <= line && line <= cell.unit.end);
    if (!covering) return undefined;
    return sliceOwnsLine(spans, allSpans, side, line, covering.unit.start, covering.unit.end)
      ? ensureEntry(covering)
      : undefined;
  };
  for (const note of pinned.notes ?? []) entryAt(note.side, note.line)?.notes.push(note);
  for (const comment of pinned.comments ?? [])
    entryAt(comment.side, comment.line)?.comments.push(comment);
  for (const comment of pinned.yours ?? []) {
    userEntryAt(comment.target.side, comment.target.end)?.yours.push(comment);
  }
  for (const move of pinned.moves ?? []) {
    // A move can start on a blank line. Its mark goes on the first block of the move.
    const first = inSpans(move.side, move.line)
      ? ensureEntry(
          cells[move.side].find(
            (cell) => cell.unit.end >= move.line && cell.unit.start <= move.end,
          ),
        )
      : undefined;
    if (first) first.moved ??= move;
  }
  return pins;
}

/** True when the patch adds or removes a line. An excerpt of a hunk can hold only context. */
export const patchChanges = (patch: string) =>
  /^[+-]/m.test(patch.slice(Math.max(0, patch.search(/^@@ /m))));

/** New-side lines between two rows that are not next to each other in the file. */
export function rowGap(above: MdRow, below: MdRow): Span | undefined {
  const last = cellsOf(above, "new").at(-1);
  const first = cellsOf(below, "new")[0];
  return last && first && first.unit.index - last.unit.index > 1
    ? { from: last.unit.end + 1, to: first.unit.start - 1 }
    : undefined;
}

/** First 1-based line of a code block's content: past the fence if fenced, else the block's first line. */
function codeContentStartLine(
  lines: readonly string[],
  start: number,
  startColumn: number | undefined,
): number {
  const line = (lines[start - 1] ?? "").slice((startColumn ?? 1) - 1);
  return /^ {0,3}(`{3,}|~{3,})/.test(line) ? start + 1 : start;
}

function extractTableRows(node: Extract<RootContent, { type: "table" }>): MdTableRow[] | undefined {
  if (node.children.length === 0) return undefined;
  const rows: MdTableRow[] = [];
  for (const row of node.children) {
    if (row.position === undefined) return undefined;
    rows.push({ start: row.position.start.line, end: row.position.end.line });
  }
  return rows;
}

/** Builds a source-line comment target from a rendered Markdown span, optionally extending an open draft on the same side. */
export function markdownLineTarget(
  file: { path: string; oldPath?: string },
  side: Side,
  start: number,
  end: number,
  extendFrom?: LineTarget | null,
): LineTarget {
  const path = side === "old" ? (file.oldPath ?? file.path) : file.path;
  const lo = Math.min(start, end);
  const hi = Math.max(start, end);
  if (extendFrom != null && extendFrom.side === side && extendFrom.path === path) {
    return {
      kind: "lines",
      path,
      side,
      start: Math.min(extendFrom.start, lo),
      end: Math.max(extendFrom.end, hi),
    };
  }
  return { kind: "lines", path, side, start: lo, end: hi };
}

export function rangeOverlapsDraft(
  draft: LineTarget | null,
  side: Side,
  start: number,
  end: number,
): boolean {
  return draft !== null && draft.side === side && draft.start <= end && draft.end >= start;
}

/** 1-based inclusive source line span of a non-empty code block's content lines, or undefined when empty. */
export function codeLineSpan(code: MdCode, unitEnd: number): MdTableRow | undefined {
  if (code.value.length === 0 || code.startLine > unitEnd) return undefined;
  const lineCount = code.value.split("\n").length;
  return { start: code.startLine, end: code.startLine + lineCount - 1 };
}

/** Row index in a GFM table for a source line; a line between rows (such as the delimiter row) attaches to the row above it. */
export function tableRowIndexForLine(rows: readonly MdTableRow[], line: number): number {
  let found = 0;
  for (let i = 0; i < rows.length; i++) {
    if (rows[i]!.start <= line) found = i;
    else break;
  }
  return found;
}

/** Distributes a table cell's pins across its rows. In unified context, `oldRows` maps base-side pins to the same row. */
export function tableRowPins(
  rows: readonly MdTableRow[],
  pins: CellPins | undefined,
  oldRows?: readonly MdTableRow[],
): CellPins[] {
  const byRow: CellPins[] = rows.map(() => ({ notes: [], comments: [], yours: [] }));
  if (!pins || rows.length === 0) return byRow;
  const rowFor = (side: Side, line: number) => {
    const source = side === "old" && oldRows && oldRows.length === rows.length ? oldRows : rows;
    return byRow[tableRowIndexForLine(source, line)]!;
  };
  for (const note of pins.notes) rowFor(note.side, note.line).notes.push(note);
  for (const comment of pins.comments) rowFor(comment.side, comment.line).comments.push(comment);
  for (const comment of pins.yours)
    rowFor(comment.target.side, comment.target.end).yours.push(comment);
  return byRow;
}

export function tableDraftRowIndex(
  rows: readonly MdTableRow[],
  side: Side,
  draft: LineTarget | null,
  unitStart: number,
  unitEnd: number,
): number | undefined {
  if (draft === null || draft.side !== side || rows.length === 0) return undefined;
  if (draft.end < unitStart || draft.end > unitEnd) return undefined;
  return tableRowIndexForLine(rows, draft.end);
}

export type PlacedPin<T> = { item: T; side: Side; line: number };
export type CodeBlockPins = {
  inside: {
    notes: PlacedPin<LetteredNote>[];
    comments: PlacedPin<FileComment>[];
    yours: PlacedPin<LineComment>[];
  };
  outside: CellPins;
};

/**
 * Splits a code block's pins into lines inside the syntax-highlighted body (rendered inline by Pierre)
 * and overflow pins on the fence or trailing blank lines (rendered under the cell so nothing is lost).
 */
export function partitionCodePins(opts: {
  code: MdCode;
  unitEnd: number;
  side: Side;
  pins: CellPins | undefined;
  beforeCode?: MdCode;
  beforeUnitEnd?: number;
  contextOldCode?: MdCode;
  contextOldUnitEnd?: number;
}): CodeBlockPins {
  const inside: CodeBlockPins["inside"] = { notes: [], comments: [], yours: [] };
  const outside: CellPins = { notes: [], comments: [], yours: [], moved: opts.pins?.moved };
  if (!opts.pins) return { inside, outside };

  const mainSpan = codeLineSpan(opts.code, opts.unitEnd);
  const beforeSpan =
    opts.beforeCode !== undefined && opts.beforeUnitEnd !== undefined
      ? codeLineSpan(opts.beforeCode, opts.beforeUnitEnd)
      : undefined;
  const ctxOldSpan =
    opts.contextOldCode !== undefined && opts.contextOldUnitEnd !== undefined
      ? codeLineSpan(opts.contextOldCode, opts.contextOldUnitEnd)
      : undefined;

  const place = (pinSide: Side, pinLine: number): { side: Side; line: number } | undefined => {
    if (opts.beforeCode !== undefined) {
      if (pinSide === "old") {
        return beforeSpan && pinLine >= beforeSpan.start && pinLine <= beforeSpan.end
          ? { side: "old", line: pinLine }
          : undefined;
      }
      return mainSpan && pinLine >= mainSpan.start && pinLine <= mainSpan.end
        ? { side: "new", line: pinLine }
        : undefined;
    }
    if (pinSide === opts.side) {
      return mainSpan && pinLine >= mainSpan.start && pinLine <= mainSpan.end
        ? { side: opts.side, line: pinLine }
        : undefined;
    }
    if (pinSide === "old" && opts.side === "new" && ctxOldSpan && mainSpan) {
      if (pinLine >= ctxOldSpan.start && pinLine <= ctxOldSpan.end) {
        const mapped = mainSpan.start + (pinLine - ctxOldSpan.start);
        if (mapped <= mainSpan.end) return { side: "new", line: mapped };
      }
    }
    return undefined;
  };

  for (const note of opts.pins.notes) {
    const at = place(note.side, note.line);
    if (at) inside.notes.push({ item: note, ...at });
    else outside.notes.push(note);
  }
  for (const comment of opts.pins.comments) {
    const at = place(comment.side, comment.line);
    if (at) inside.comments.push({ item: comment, ...at });
    else outside.comments.push(comment);
  }
  for (const comment of opts.pins.yours) {
    const at = place(comment.target.side, comment.target.end);
    if (at) inside.yours.push({ item: comment, ...at });
    else outside.yours.push(comment);
  }
  return { inside, outside };
}
