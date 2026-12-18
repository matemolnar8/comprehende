import assert from "node:assert/strict";
import fc from "fast-check";
import type { ElementContent } from "hast";
import { describe, it } from "vite-plus/test";
import { parseUnifiedDiff } from "../../git/diff.ts";
import type { DiffLine, FocusRange } from "../../schema/types.ts";
import type { LiveHunk } from "../api.ts";
import { fileFocus, focusBlocks, toggleHunk, hunkGaps } from "./focus.ts";
import {
  codeLineSpan,
  markNodes,
  partitionCodePins,
  tableRowPins,
  type Mark,
} from "./markdown-diff.ts";

function buildPatchAndHunks(specs: readonly { lines: readonly ("ctx" | "add" | "del")[] }[]): {
  patch: string;
  hunks: LiveHunk[];
} {
  let oldPos = 1;
  let newPos = 1;
  const hunks: LiveHunk[] = [];
  const header = "diff --git a/src/a.ts b/src/a.ts\n--- a/src/a.ts\n+++ b/src/a.ts\n";
  const blocks: string[] = [];
  for (const spec of specs) {
    const oldStart = oldPos;
    const newStart = newPos;
    const lines: DiffLine[] = spec.lines.map((kind, i) => {
      const text = `line ${oldPos}_${newPos}_${i}`;
      if (kind === "add") {
        return { kind, oldNumber: null, newNumber: newPos++, text };
      }
      if (kind === "del") {
        return { kind, oldNumber: oldPos++, newNumber: null, text };
      }
      return { kind, oldNumber: oldPos++, newNumber: newPos++, text };
    });
    const oldLines = oldPos - oldStart;
    const newLines = newPos - newStart;
    const hunkHeader = `@@ -${oldStart},${oldLines} +${newStart},${newLines} @@`;
    const body = lines.map(
      (l) => `${l.kind === "add" ? "+" : l.kind === "del" ? "-" : " "}${l.text}`,
    );
    blocks.push([hunkHeader, ...body].join("\n"));
    hunks.push({
      path: "src/a.ts",
      oldStart,
      oldLines,
      newStart,
      newLines,
      header: hunkHeader,
      language: "typescript",
      lines,
    });
    oldPos += 10;
    newPos += 10;
  }
  return { patch: `${header}${blocks.join("\n")}\n`, hunks };
}

function nodesText(nodes: readonly ElementContent[]): string {
  return nodes
    .map((node) =>
      node.type === "text" ? node.value : node.type === "element" ? nodesText(node.children) : "",
    )
    .join("");
}

describe("focus slicing and markdown markNodes properties", () => {
  it("focusBlocks conserves every hunk line, emits parseable sub-hunks, and toggleHunk is an involution", () => {
    const hunkSpecArb = fc.array(
      fc.record({
        lines: fc.array(fc.constantFrom<"ctx" | "add" | "del">("ctx", "add", "del"), {
          minLength: 2,
          maxLength: 14,
        }),
      }),
      { minLength: 1, maxLength: 3 },
    );

    fc.assert(
      fc.property(
        hunkSpecArb,
        fc.integer({ min: 0, max: 10 }),
        fc.integer({ min: 0, max: 10 }),
        (specs, a, b) => {
          const { patch, hunks } = buildPatchAndHunks(specs);
          const withNew = hunks.find((h) => h.lines.some((l) => l.newNumber !== null));
          fc.pre(withNew !== undefined);
          const newNums = withNew.lines.flatMap((l) => (l.newNumber === null ? [] : [l.newNumber]));
          const lo = newNums[Math.min(a, b) % newNums.length]!;
          const hi = newNums[Math.max(a, b) % newNums.length]!;
          const range: FocusRange = {
            path: "src/a.ts",
            side: "new",
            start: Math.min(lo, hi),
            end: Math.max(lo, hi),
            caption: "Focus.",
          };
          const focus = fileFocus(hunks, [range]);
          const blocks = focusBlocks(patch, hunks, focus, new Set(), []);
          assert.ok(blocks !== undefined);

          // Total lines across diff + hidden blocks must equal total lines in all hunks.
          let shownLines = 0;
          let hiddenLines = 0;
          for (const block of blocks) {
            if (block.kind === "hidden") {
              hiddenLines += block.count;
            } else if (block.kind === "diff") {
              const reparsed = parseUnifiedDiff(block.patch);
              assert.equal(reparsed.length, 1);
              for (const h of reparsed[0]!.hunks) {
                shownLines += h.lines.length;
              }
            }
          }
          const totalLines = hunks.reduce((sum, h) => sum + h.lines.length, 0);
          assert.equal(shownLines + hiddenLines, totalLines);

          // hunkGaps spans are always valid (from <= to).
          for (const gap of hunkGaps(blocks, hunks).values()) {
            assert.ok(gap.from <= gap.to);
          }

          // Toggling a closed focus bar twice restores the original open set.
          const bar = blocks.find((block) => block.kind === "bar");
          assert.ok(bar !== undefined && bar.kind === "bar");
          const opened = toggleHunk(new Set(), bar);
          const openedBlocks = focusBlocks(patch, hunks, focus, opened, []);
          const openedBar = openedBlocks?.find(
            (block) => block.kind === "bar" && block.key === bar.key,
          );
          assert.ok(openedBar !== undefined && openedBar.kind === "bar" && openedBar.whole);
          const closed = toggleHunk(opened, openedBar);
          assert.deepEqual([...closed], []);
        },
      ),
      { numRuns: 150 },
    );
  });

  it("markNodes never drops or duplicates text characters across arbitrary element trees and mark ranges", () => {
    const wordArb = fc.string({
      unit: fc.constantFrom("a", "b", "c", "1", " ", "."),
      minLength: 1,
      maxLength: 12,
    });
    const treeArb = fc.array(
      fc.oneof(
        wordArb.map((value): ElementContent => ({ type: "text", value })),
        fc.array(wordArb, { minLength: 1, maxLength: 3 }).map((parts): ElementContent => ({
          type: "element",
          tagName: "strong",
          properties: {},
          children: parts.map((value) => ({ type: "text", value })),
        })),
      ),
      { minLength: 1, maxLength: 6 },
    );

    fc.assert(
      fc.property(
        treeArb,
        fc.array(fc.integer({ min: 0, max: 60 }), { minLength: 0, maxLength: 8 }),
        (nodes, rawPoints) => {
          const original = nodesText(nodes);
          const pts = [...new Set(rawPoints.map((p) => p % (original.length + 1)))].sort(
            (x, y) => x - y,
          );
          const marks: Mark[] = [];
          for (let i = 0; i + 1 < pts.length; i += 2) {
            marks.push({ from: pts[i]!, to: pts[i + 1]! });
          }
          const marked = markNodes(nodes, marks);
          assert.equal(nodesText(marked), original);
        },
      ),
      { numRuns: 200 },
    );
  });

  it("tableRowPins conserves every pin without loss or duplication across arbitrary row layouts", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 30 }),
        fc.integer({ min: 1, max: 10 }),
        fc.array(
          fc.record({
            id: fc.string({ minLength: 1, maxLength: 6 }),
            side: fc.constantFrom<"old" | "new">("old", "new"),
            line: fc.integer({ min: 1, max: 60 }),
          }),
          { minLength: 0, maxLength: 15 },
        ),
        (start, rowCount, rawComments) => {
          // Header at `start`, delimiter at `start + 1`, body rows at `start + 2 ..`.
          const rows = Array.from({ length: rowCount }, (_, i) => {
            const line = i === 0 ? start : start + 1 + i;
            return { start: line, end: line };
          });
          const yours = rawComments.map((item, idx) => ({
            id: `${idx}:${item.id}`,
            target: {
              kind: "lines" as const,
              path: "doc.md",
              side: item.side,
              start: item.line,
              end: item.line,
            },
            body: "note",
          }));
          const distributed = tableRowPins(rows, { notes: [], comments: [], yours });
          assert.equal(distributed.length, rowCount);
          const placedIds = distributed.flatMap((bucket) => bucket.yours.map((c) => c.id)).sort();
          assert.deepEqual(placedIds, yours.map((c) => c.id).sort());
        },
      ),
      { numRuns: 150 },
    );
  });

  it("partitionCodePins conserves every pin and keeps inside pins strictly within the code body span", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 2, max: 40 }),
        fc.integer({ min: 1, max: 12 }),
        fc.array(
          fc.record({
            side: fc.constantFrom<"old" | "new">("old", "new"),
            line: fc.integer({ min: 1, max: 60 }),
          }),
          { minLength: 0, maxLength: 15 },
        ),
        (startLine, lineCount, rawComments) => {
          const code = {
            lang: "ts",
            value: Array.from({ length: lineCount }, (_, i) => `const x${i} = ${i};`).join("\n"),
            startLine,
          };
          const unitEnd = startLine + lineCount; // closing fence line
          const span = codeLineSpan(code, unitEnd)!;
          const yours = rawComments.map((item, idx) => ({
            id: String(idx),
            target: {
              kind: "lines" as const,
              path: "doc.md",
              side: item.side,
              start: item.line,
              end: item.line,
            },
            body: "x",
          }));
          const result = partitionCodePins({
            code,
            unitEnd,
            side: "new",
            pins: { notes: [], comments: [], yours },
          });
          for (const placed of result.inside.yours) {
            assert.ok(placed.line >= span.start && placed.line <= span.end);
          }
          const allIds = [
            ...result.inside.yours.map((p) => p.item.id),
            ...result.outside.yours.map((c) => c.id),
          ].sort();
          assert.deepEqual(allIds, yours.map((c) => c.id).sort());
        },
      ),
      { numRuns: 150 },
    );
  });
});
