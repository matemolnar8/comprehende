import assert from "node:assert/strict";
import fc from "fast-check";
import { describe, it } from "vite-plus/test";
import { flattenHunks } from "../git/diff.ts";
import { hunkKey } from "../schema/identity.ts";
import type {
  DiffFile,
  DiffLine,
  FocusRange,
  LineNote,
  LiveHunk,
  ReviewDocument,
} from "../schema/types.ts";
import { anchorErrors } from "./anchors.ts";
import { joinCoverage } from "./coverage.ts";
import { matchHunks, refreshDocument } from "./refresh.ts";

const PATHS = ["src/a.ts", "src/sub/b.ts", "src/sub/deep/c.ts", "lib/d.ts"];

function makeDiffFiles(
  specs: readonly {
    path: string;
    hunks: readonly {
      oldStart: number;
      newStart: number;
      body: readonly ("add" | "del" | "ctx")[];
    }[];
  }[],
): DiffFile[] {
  const seen = new Set<string>();
  const out: DiffFile[] = [];
  for (const spec of specs) {
    if (seen.has(spec.path)) {
      continue;
    }
    seen.add(spec.path);
    let oldPos = 1;
    let newPos = 1;
    const hunks: LiveHunk[] = spec.hunks.map((h) => {
      const oldStart = Math.max(oldPos, h.oldStart);
      const newStart = Math.max(newPos, h.newStart);
      let oc = oldStart;
      let nc = newStart;
      const lines: DiffLine[] = h.body.map((kind, i) => {
        if (kind === "add") {
          return { kind, oldNumber: null, newNumber: nc++, text: `line-${i}` };
        }
        if (kind === "del") {
          return { kind, oldNumber: oc++, newNumber: null, text: `line-${i}` };
        }
        return { kind, oldNumber: oc++, newNumber: nc++, text: `ctx-${i}` };
      });
      const oldLines = oc - oldStart;
      const newLines = nc - newStart;
      oldPos = oc + 3;
      newPos = nc + 3;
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
    out.push({
      path: spec.path,
      status: "modified",
      binary: false,
      image: false,
      headerPatch: `diff --git a/${spec.path} b/${spec.path}\n`,
      patch: "",
      hunks,
    });
  }
  return out;
}

const filesSpecArb = fc
  .array(
    fc.record({
      path: fc.constantFrom(...PATHS),
      hunks: fc.array(
        fc.record({
          oldStart: fc.integer({ min: 1, max: 80 }),
          newStart: fc.integer({ min: 1, max: 80 }),
          body: fc.array(fc.constantFrom<"add" | "del" | "ctx">("add", "del", "ctx"), {
            minLength: 1,
            maxLength: 6,
          }),
        }),
        { minLength: 1, maxLength: 3 },
      ),
    }),
    { minLength: 1, maxLength: 4 },
  )
  .map(makeDiffFiles);

function coveringDoc(files: readonly DiffFile[]): ReviewDocument {
  const live = flattenHunks(files);
  const focus: FocusRange[] = [];
  const notes: LineNote[] = [];
  for (const hunk of live) {
    if (hunk.newLines > 0) {
      focus.push({
        path: hunk.path,
        side: "new",
        start: hunk.newStart,
        end: Math.min(hunk.newStart + hunk.newLines - 1, hunk.newStart + 2),
        caption: "Check this hunk.",
      });
      if (notes.length < 3) {
        notes.push({ path: hunk.path, side: "new", line: hunk.newStart, body: "Note." });
      }
    }
  }
  return {
    version: 1,
    size: "small",
    source: { baseRef: "main", headRef: "HEAD", baseSha: "a".repeat(40), headSha: "b".repeat(40) },
    title: "Test review",
    summary: "Covers all live hunks.",
    groups: [
      {
        id: "g1",
        title: "Group one",
        summary: "Main group.",
        suggestedOrder: 0,
        focus: focus.length > 0 ? focus : undefined,
        notes: notes.length > 0 ? notes : undefined,
        hunkRefs: live.map((h) => ({ path: h.path, oldStart: h.oldStart, newStart: h.newStart })),
      },
    ],
  };
}

describe("coverage and refresh properties", () => {
  it("joinCoverage partitions live hunks cleanly and ignores lockfiles", () => {
    fc.assert(
      fc.property(filesSpecArb, fc.boolean(), (files, assignFirst) => {
        const live = flattenHunks(files);
        const doc: ReviewDocument = {
          version: 1,
          size: "small",
          source: { baseRef: "main", headRef: "HEAD" },
          title: "T",
          summary: "S",
          groups: [
            {
              id: "g1",
              title: "G1",
              summary: "S1",
              suggestedOrder: 0,
              hunkRefs: [
                { path: "pnpm-lock.yaml" },
                ...(assignFirst && live[0] !== undefined ? [{ path: live[0].path }] : []),
              ],
            },
          ],
        };
        const cov = joinCoverage(doc, live);
        assert.equal(cov.totalHunks, live.length);
        assert.equal(cov.assignedHunks + cov.unassigned.length, live.length);
        assert.equal(
          cov.stale.some((r) => "path" in r && r.path === "pnpm-lock.yaml"),
          false,
        );
        const assignedSet = new Set(cov.groups.flatMap((g) => g.hunks.map(hunkKey)));
        for (const u of cov.unassigned) {
          assert.equal(assignedSet.has(hunkKey(u)), false);
        }
      }),
      { numRuns: 120 },
    );
  });

  it("matchHunks conserves hunk counts on both previous and next sides", () => {
    fc.assert(
      fc.property(filesSpecArb, filesSpecArb, (prev, next) => {
        const delta = matchHunks(prev, next);
        const matched = delta.same.length + delta.changed.length + delta.reformat.length;
        assert.equal(matched + delta.removed.length, flattenHunks(prev).length);
        assert.equal(matched + delta.added.length, flattenHunks(next).length);
      }),
      { numRuns: 150 },
    );
  });

  it("refreshDocument always produces full coverage and valid carried anchors", () => {
    fc.assert(
      fc.property(filesSpecArb, filesSpecArb, (prev, next) => {
        const doc = coveringDoc(prev);
        const nextSource = {
          baseRef: "main",
          headRef: "HEAD",
          baseSha: "a".repeat(40),
          headSha: "c".repeat(40),
        };
        const refreshed = refreshDocument(doc, prev, next, nextSource);
        const cov = joinCoverage(refreshed.document, flattenHunks(next));
        assert.equal(cov.unassigned.length, 0);
        assert.deepEqual(anchorErrors(cov), []);
      }),
      { numRuns: 150 },
    );
  });

  it("refreshDocument on identical diffs is a no-op with zero edits and all anchors preserved", () => {
    fc.assert(
      fc.property(filesSpecArb, (files) => {
        const doc = coveringDoc(files);
        const refreshed = refreshDocument(doc, files, files, doc.source);
        assert.equal(refreshed.delta.changed.length, 0);
        assert.equal(refreshed.delta.reformat.length, 0);
        assert.equal(refreshed.delta.added.length, 0);
        assert.equal(refreshed.delta.removed.length, 0);
        assert.equal(refreshed.update, undefined);
        assert.deepEqual(refreshed.document.groups[0]?.focus, doc.groups[0]?.focus);
        assert.deepEqual(refreshed.document.groups[0]?.notes, doc.groups[0]?.notes);
      }),
      { numRuns: 100 },
    );
  });
});
