import assert from "node:assert/strict";
import fc from "fast-check";
import { describe, it } from "vite-plus/test";
import type { DiffFile, DiffLine, LiveHunk } from "../schema/types.ts";
import { buildPregroupDigest, formatBatch, readingPlan } from "./batch.ts";

function buildFiles(
  specs: readonly {
    id: number;
    hunks: readonly { lines: readonly { kind: "ctx" | "add" | "del"; payload: string }[] }[];
  }[],
): DiffFile[] {
  return specs.map((spec, fileIdx) => {
    const path = `src/f${fileIdx}-${spec.id}.ts`;
    let oldPos = 1;
    let newPos = 1;
    const hunks: LiveHunk[] = spec.hunks.map((h, hunkIdx) => {
      const oldStart = oldPos;
      const newStart = newPos;
      const lines: DiffLine[] = h.lines.map((l, lineIdx) => {
        const text = `F${fileIdx}H${hunkIdx}L${lineIdx}:${l.payload}`;
        if (l.kind === "add") {
          return { kind: "add", oldNumber: null, newNumber: newPos++, text };
        }
        if (l.kind === "del") {
          return { kind: "del", oldNumber: oldPos++, newNumber: null, text };
        }
        return { kind: "ctx", oldNumber: oldPos++, newNumber: newPos++, text };
      });
      const oldLines = oldPos - oldStart;
      const newLines = newPos - newStart;
      oldPos += 5;
      newPos += 5;
      const header = `@@ -${oldStart},${oldLines} +${newStart},${newLines} @@`;
      const patch = `${header}\n${lines.map((l) => `${l.kind === "add" ? "+" : l.kind === "del" ? "-" : " "}${l.text}`).join("\n")}\n`;
      return {
        path,
        oldStart,
        oldLines,
        newStart,
        newLines,
        header,
        lines,
        patch,
      };
    });
    const headerPatch = `diff --git a/${path} b/${path}\n--- a/${path}\n+++ b/${path}\n`;
    return {
      path,
      status: "modified",
      binary: false,
      image: false,
      headerPatch,
      patch: `${headerPatch}${hunks.map((h) => h.patch).join("")}`,
      hunks,
    };
  });
}

const filesArb = fc
  .array(
    fc.record({
      id: fc.integer({ min: 0, max: 99 }),
      hunks: fc.array(
        fc.record({
          lines: fc.array(
            fc.record({
              kind: fc.constantFrom<"ctx" | "add" | "del">("ctx", "add", "del"),
              payload: fc.string({
                unit: fc.constantFrom("x", "y", "z", "0", " "),
                minLength: 1,
                maxLength: 30,
              }),
            }),
            { minLength: 1, maxLength: 8 },
          ),
        }),
        { minLength: 1, maxLength: 4 },
      ),
    }),
    { minLength: 1, maxLength: 4 },
  )
  .map(buildFiles);

describe("batch packer properties", () => {
  it("emits every line of every non-skipped hunk in exact order with no drops or duplicates", () => {
    fc.assert(
      fc.property(filesArb, fc.integer({ min: 220, max: 2500 }), (files, budget) => {
        const plan = readingPlan(files, budget);
        const allText = plan.batches.map((_, i) => formatBatch(plan, i + 1)).join("\n");

        const expectedTokens = plan.read.flatMap(({ file }) =>
          file.hunks.flatMap((hunk) => hunk.lines.map((line) => line.text)),
        );
        const foundTokens = [...allText.matchAll(/F\d+H\d+L\d+:[^\n]*/g)].map((m) => m[0]);
        assert.deepEqual(foundTokens, expectedTokens);

        // Last batch ends with `# Last batch`, earlier ones with `# Next:`.
        for (let i = 0; i < plan.batches.length; i++) {
          const formatted = formatBatch(plan, i + 1);
          if (i < plan.batches.length - 1) {
            assert.ok(formatted.endsWith(`# Next: show --batch ${i + 2}`));
          } else {
            assert.ok(formatted.endsWith("# Last batch"));
          }
        }
      }),
      { numRuns: 120 },
    );
  });

  it("buildPregroupDigest inlines batch 1 only when the combined output fits the budget", () => {
    fc.assert(
      fc.property(filesArb, fc.integer({ min: 250, max: 4000 }), (files, budget) => {
        const plan = readingPlan(files, budget);
        const { inline, text: output } = buildPregroupDigest(plan, "main...HEAD", { budget });
        if (inline) {
          assert.ok(output.includes("read: inline"));
          assert.ok(output.length <= budget, `inline output ${output.length} exceeded ${budget}`);
          assert.ok(output.endsWith("# Last batch"));
        } else {
          assert.ok(!output.includes("read: inline"));
        }
      }),
      { numRuns: 100 },
    );
  });
});
