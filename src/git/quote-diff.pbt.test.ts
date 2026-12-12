import assert from "node:assert/strict";
import fc from "fast-check";
import { describe, it } from "vite-plus/test";
import { filePatchFromGit, parseUnifiedDiff } from "./diff.ts";
import { parseNameStatus, parseNumstat } from "./name-status.ts";
import { unquoteGitPath } from "./quote.ts";

const ESCAPE_BY_BYTE = new Map<number, string>([
  [0x07, "\\a"],
  [0x08, "\\b"],
  [0x09, "\\t"],
  [0x0a, "\\n"],
  [0x0b, "\\v"],
  [0x0c, "\\f"],
  [0x0d, "\\r"],
  [0x22, '\\"'],
  [0x5c, "\\\\"],
]);

/** Encodes a path using git's C-style quoting (`core.quotePath = true`). */
function gitQuotePath(path: string): string {
  const bytes = new TextEncoder().encode(path);
  let out = '"';
  for (const byte of bytes) {
    const escaped = ESCAPE_BY_BYTE.get(byte);
    if (escaped !== undefined) {
      out += escaped;
    } else if (byte < 0x20 || byte >= 0x7f) {
      out += `\\${byte.toString(8).padStart(3, "0")}`;
    } else {
      out += String.fromCharCode(byte);
    }
  }
  return `${out}"`;
}

const segmentArb = fc
  .string({
    unit: fc.constantFrom("a", "b", "0", "-", "_", ".", " ", "é", "日", '"', "\\", "\t"),
    minLength: 1,
    maxLength: 12,
  })
  .filter((s) => s.trim() !== "" && s !== "." && s !== "..");

const gitPathArb = fc
  .array(segmentArb, { minLength: 1, maxLength: 3 })
  .map((parts) => parts.join("/"));

const plainPathArb = fc
  .array(
    fc
      .string({
        unit: fc.constantFrom("a", "b", "c", "1", "-", "_", ".", " "),
        minLength: 1,
        maxLength: 10,
      })
      .filter((s) => s.trim() !== "" && s !== "." && s !== ".."),
    { minLength: 1, maxLength: 3 },
  )
  .map((parts) => parts.join("/"));

describe("git quote and diff parser properties", () => {
  it("unquoteGitPath inverts git C-style quoting for arbitrary Unicode, spaces, quotes, and controls", () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 0, maxLength: 40 }).filter((s) => !s.includes("\0")),
        (raw) => {
          assert.equal(unquoteGitPath(gitQuotePath(raw)), raw);
        },
      ),
      { numRuns: 200 },
    );
  });

  it("parseUnifiedDiff preserves exact patch text and monotonic line numbers", () => {
    const hunkLineArb = fc.record({
      prefix: fc.constantFrom(" ", "+", "-"),
      text: fc
        .string({
          unit: fc.constantFrom("a", "b", "1", " ", "+", "-", "@", "\\"),
          minLength: 0,
          maxLength: 24,
        })
        .filter((s) => !s.startsWith("diff --git ")),
    });

    const fileSpecArb = fc.record({
      path: plainPathArb,
      hunks: fc.array(
        fc.record({
          oldStart: fc.integer({ min: 1, max: 500 }),
          newStart: fc.integer({ min: 1, max: 500 }),
          lines: fc.array(hunkLineArb, { minLength: 1, maxLength: 10 }),
        }),
        { minLength: 1, maxLength: 3 },
      ),
    });

    fc.assert(
      fc.property(fc.array(fileSpecArb, { minLength: 1, maxLength: 4 }), (specs) => {
        const chunks = specs.map((spec) => {
          const needsTab = spec.path.includes(" ");
          const suffix = needsTab ? "\t" : "";
          const header = [
            `diff --git a/${spec.path} b/${spec.path}`,
            `--- a/${spec.path}${suffix}`,
            `+++ b/${spec.path}${suffix}`,
          ];
          const hunkBlocks = spec.hunks.map((h) => {
            const oldLines = h.lines.filter((l) => l.prefix !== "+").length;
            const newLines = h.lines.filter((l) => l.prefix !== "-").length;
            return [
              `@@ -${h.oldStart},${oldLines} +${h.newStart},${newLines} @@`,
              ...h.lines.map((l) => `${l.prefix}${l.text}`),
            ].join("\n");
          });
          return `${header.join("\n")}\n${hunkBlocks.join("\n")}\n`;
        });
        const diffText = chunks.join("");
        const parsed = parseUnifiedDiff(diffText);

        assert.equal(parsed.length, specs.length);
        for (let i = 0; i < specs.length; i++) {
          const spec = specs[i]!;
          const file = parsed[i]!;
          assert.equal(file.path, spec.path);
          assert.equal(file.hunks.length, spec.hunks.length);
          assert.equal(filePatchFromGit(file, file.hunks), file.patch);
          for (let j = 0; j < spec.hunks.length; j++) {
            const h = file.hunks[j]!;
            const oldNums = h.lines.flatMap((l) => (l.oldNumber === null ? [] : [l.oldNumber]));
            const newNums = h.lines.flatMap((l) => (l.newNumber === null ? [] : [l.newNumber]));
            assert.equal(oldNums.length, h.oldLines);
            assert.equal(newNums.length, h.newLines);
            for (let k = 1; k < oldNums.length; k++) {
              assert.equal(oldNums[k], oldNums[k - 1]! + 1);
            }
            for (let k = 1; k < newNums.length; k++) {
              assert.equal(newNums[k], newNums[k - 1]! + 1);
            }
          }
        }
      }),
      { numRuns: 120 },
    );
  });

  it("parseNameStatus and parseNumstat round-trip -z records with arbitrary paths", () => {
    const entryArb = fc.oneof(
      fc.record({
        code: fc.constantFrom("A", "M", "D"),
        path: gitPathArb,
        added: fc.option(fc.integer({ min: 0, max: 5000 }), { nil: null }),
        removed: fc.option(fc.integer({ min: 0, max: 5000 }), { nil: null }),
      }),
      fc
        .record({
          kind: fc.constantFrom("R", "C"),
          score: fc.integer({ min: 0, max: 100 }),
          oldPath: gitPathArb,
          path: gitPathArb,
          added: fc.option(fc.integer({ min: 0, max: 5000 }), { nil: null }),
          removed: fc.option(fc.integer({ min: 0, max: 5000 }), { nil: null }),
        })
        .filter((e) => e.oldPath !== e.path),
    );

    fc.assert(
      fc.property(fc.array(entryArb, { minLength: 1, maxLength: 8 }), (rawEntries) => {
        const seen = new Set<string>();
        const entries = rawEntries.filter((e) => {
          if (seen.has(e.path)) {
            return false;
          }
          seen.add(e.path);
          return true;
        });

        const nameStatusZ = entries
          .map((e) =>
            "oldPath" in e
              ? `${e.kind}${String(e.score).padStart(3, "0")}\0${e.oldPath}\0${e.path}\0`
              : `${e.code}\0${e.path}\0`,
          )
          .join("");
        const parsedStatus = parseNameStatus(nameStatusZ);
        assert.equal(parsedStatus.length, entries.length);
        for (let i = 0; i < entries.length; i++) {
          const want = entries[i]!;
          const got = parsedStatus[i]!;
          assert.equal(got.path, want.path);
          if ("oldPath" in want) {
            assert.equal(got.oldPath, want.oldPath);
            assert.equal(got.status, "renamed");
            assert.equal(got.similarity, want.score);
            assert.equal(got.copy === true, want.kind === "C");
          }
        }

        const numstatZ = entries
          .map((e) => {
            const a = e.added === null ? "-" : String(e.added);
            const r = e.removed === null ? "-" : String(e.removed);
            return "oldPath" in e
              ? `${a}\t${r}\t\0${e.oldPath}\0${e.path}\0`
              : `${a}\t${r}\t${e.path}\0`;
          })
          .join("");
        const parsedStats = parseNumstat(numstatZ);
        assert.equal(parsedStats.size, entries.length);
        for (const want of entries) {
          const got = parsedStats.get(want.path);
          assert.ok(got, `missing numstat for ${want.path}`);
          assert.equal(got.added, want.added);
          assert.equal(got.removed, want.removed);
        }
      }),
      { numRuns: 120 },
    );
  });
});
