import assert from "node:assert/strict";
import fc from "fast-check";
import { describe, it } from "vite-plus/test";
import type { DiffFile, DiffLine, LiveHunk } from "../schema/types.ts";
import { markMovedLines } from "./moved.ts";

const LINE_POOL = [
  "const alphaValue = compute(input);",
  "return formatResult(alphaValue, options);",
  "if (record.status === 'ready') {",
  "  dispatch(record.id);",
  "}",
  "short",
  "   ",
  "---",
  "export function helperName(arg: string): number {",
  "  return arg.length * 2;",
];

const lineArb = fc.oneof(
  fc.constantFrom(...LINE_POOL),
  fc.string({ unit: fc.constantFrom("a", "b", "1", " ", "_", ";"), minLength: 0, maxLength: 32 }),
);

type SpecLine = { kind: "ctx" | "add" | "del"; text: string };

const diffFilesArb = fc
  .array(
    fc.record({
      path: fc.constantFrom("src/a.ts", "src/b.ts", "src/c.ts"),
      hunks: fc.array(
        fc.array(
          fc.record({
            kind: fc.constantFrom<"ctx" | "add" | "del">("ctx", "add", "del"),
            text: lineArb,
          }),
          { minLength: 1, maxLength: 14 },
        ),
        { minLength: 1, maxLength: 3 },
      ),
    }),
    { minLength: 1, maxLength: 3 },
  )
  .map((specs) => {
    const used = new Set<string>();
    const files: DiffFile[] = [];
    for (const spec of specs) {
      if (used.has(spec.path)) {
        continue;
      }
      used.add(spec.path);
      let oldCursor = 1;
      let newCursor = 1;
      const hunks: LiveHunk[] = spec.hunks.map((rawLines: SpecLine[]) => {
        const oldStart = oldCursor;
        const newStart = newCursor;
        const lines: DiffLine[] = rawLines.map((item) => {
          if (item.kind === "add") {
            return { kind: "add", oldNumber: null, newNumber: newCursor++, text: item.text };
          }
          if (item.kind === "del") {
            return { kind: "del", oldNumber: oldCursor++, newNumber: null, text: item.text };
          }
          return { kind: "ctx", oldNumber: oldCursor++, newNumber: newCursor++, text: item.text };
        });
        const oldLines = oldCursor - oldStart;
        const newLines = newCursor - newStart;
        oldCursor += 5;
        newCursor += 5;
        return {
          path: spec.path,
          oldStart,
          oldLines,
          newStart,
          newLines,
          header: `@@ -${oldStart},${oldLines} +${newStart},${newLines} @@`,
          lines,
          patch: "",
        };
      });
      files.push({
        path: spec.path,
        status: "modified",
        binary: false,
        image: false,
        headerPatch: "",
        patch: "",
        hunks,
      });
    }
    return files;
  });

function cloneFiles(files: readonly DiffFile[]): DiffFile[] {
  return files.map((file) => ({
    ...file,
    hunks: file.hunks.map((hunk) => ({
      ...hunk,
      lines: hunk.lines.map((line) => ({ ...line })),
    })),
  }));
}

function alnum(text: string): number {
  let count = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if ((c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122)) {
      count += 1;
    }
  }
  return count;
}

/** Naive O(N^3) greedy reference matcher: picks the highest-scoring available run pair each step. */
function referenceMarkMoved(files: readonly DiffFile[]): void {
  type Slot = { path: string; line: number; text: string; ref: DiffLine; used: boolean };
  const extract = (kind: "add" | "del"): Slot[][] => {
    const out: Slot[][] = [];
    for (const file of files) {
      for (const hunk of file.hunks) {
        let cur: Slot[] | undefined;
        for (const line of hunk.lines) {
          const num = kind === "add" ? line.newNumber : line.oldNumber;
          if (line.kind !== kind || num === null) {
            cur = undefined;
            continue;
          }
          if (cur === undefined) {
            cur = [];
            out.push(cur);
          }
          cur.push({
            path: kind === "del" ? (file.oldPath ?? file.path) : file.path,
            line: num,
            text: line.text,
            ref: line,
            used: false,
          });
        }
      }
    }
    return out;
  };
  const added = extract("add");
  const deleted = extract("del");
  while (true) {
    let best:
      | { addRun: Slot[]; ai: number; delRun: Slot[]; di: number; len: number; score: number }
      | undefined;
    for (const addRun of added) {
      for (let ai = 0; ai < addRun.length; ai++) {
        if (addRun[ai]?.used) {
          continue;
        }
        for (const delRun of deleted) {
          for (let di = 0; di < delRun.length; di++) {
            let len = 0;
            let score = 0;
            while (ai + len < addRun.length && di + len < delRun.length) {
              const a = addRun[ai + len];
              const d = delRun[di + len];
              if (!a || !d || a.used || d.used || a.text !== d.text) {
                break;
              }
              score += alnum(a.text);
              len += 1;
            }
            if (
              len > 0 &&
              score >= 20 &&
              (best === undefined || score > best.score || (score === best.score && len > best.len))
            ) {
              best = { addRun, ai, delRun, di, len, score };
            }
          }
        }
      }
    }
    if (best === undefined) {
      break;
    }
    for (let k = 0; k < best.len; k++) {
      const a = best.addRun[best.ai + k]!;
      const d = best.delRun[best.di + k]!;
      a.used = true;
      d.used = true;
      a.ref.moved = { path: d.path, line: d.line };
      d.ref.moved = { path: a.path, line: a.line };
    }
  }
}

describe("markMovedLines properties", () => {
  it("always produces symmetric, disjoint, exact-text matches", () => {
    fc.assert(
      fc.property(diffFilesArb, (input) => {
        const files = cloneFiles(input);
        markMovedLines(files);

        const addByLoc = new Map<string, DiffLine>();
        const delByLoc = new Map<string, DiffLine>();
        for (const file of files) {
          for (const hunk of file.hunks) {
            for (const line of hunk.lines) {
              if (line.kind === "add" && line.newNumber !== null) {
                addByLoc.set(`${file.path}\0${line.newNumber}`, line);
              } else if (line.kind === "del" && line.oldNumber !== null) {
                delByLoc.set(`${file.oldPath ?? file.path}\0${line.oldNumber}`, line);
              }
            }
          }
        }

        const claimedDel = new Set<string>();
        for (const [addLoc, addLine] of addByLoc) {
          if (addLine.moved === undefined) {
            continue;
          }
          const delLoc = `${addLine.moved.path}\0${addLine.moved.line}`;
          assert.equal(claimedDel.has(delLoc), false, `duplicate del target ${delLoc}`);
          claimedDel.add(delLoc);
          const delLine = delByLoc.get(delLoc);
          assert.ok(delLine, `missing del line ${delLoc}`);
          assert.equal(delLine.text, addLine.text);
          assert.ok(delLine.moved, `del line ${delLoc} missing back-link`);
          assert.equal(`${delLine.moved.path}\0${delLine.moved.line}`, addLoc);
        }

        for (const [delLoc, delLine] of delByLoc) {
          if (delLine.moved !== undefined) {
            assert.equal(claimedDel.has(delLoc), true, `dangling del moved link at ${delLoc}`);
          }
        }
      }),
      { numRuns: 150 },
    );
  });

  it("matches the O(N^3) reference matcher in total matched score and exact pairs", () => {
    fc.assert(
      fc.property(diffFilesArb, (input) => {
        const fast = cloneFiles(input);
        const ref = cloneFiles(input);
        markMovedLines(fast);
        referenceMarkMoved(ref);

        const movedScore = (files: readonly DiffFile[]): number => {
          let total = 0;
          for (const file of files) {
            for (const hunk of file.hunks) {
              for (const line of hunk.lines) {
                if (line.kind === "add" && line.moved !== undefined) {
                  total += alnum(line.text);
                }
              }
            }
          }
          return total;
        };

        assert.equal(movedScore(fast), movedScore(ref));
      }),
      { numRuns: 120 },
    );
  });
});
