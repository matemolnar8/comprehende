import assert from "node:assert/strict";
import { describe, it } from "vite-plus/test";
import {
  anchorLineInHunks,
  commentsPrompt,
  lineCommentsOn,
  lineRangeLabel,
  lineTargetFromRange,
  parseCommentsPromptMode,
  parseStoredComments,
  type ReviewComment,
} from "./review-comments.ts";

const baseSha = "a".repeat(40);
const headSha = "b".repeat(40);
const mergeBaseSha = "c".repeat(40);

const review = {
  repo: { name: "shop", origin: "git@github.com:acme/shop.git", root: "/work/shop" },
  resolved: {
    baseSha,
    headSha,
    mergeBaseSha,
    baseRef: "main",
    headRef: "feature/cart",
  },
  commits: [],
  document: {
    sources: [
      { id: "t1", kind: "ticket", label: "#7", url: "https://example.com/issues/7" },
      { id: "x1", kind: "transcript", label: "Agent chat" },
    ],
  },
} as const satisfies Parameters<typeof commentsPrompt>[0];

const comments: ReviewComment[] = [
  {
    id: "1",
    target: { kind: "lines", path: "src/cart.ts", side: "new", start: 10, end: 12 },
    body: "Rename `total` to `subtotal`.",
  },
  {
    id: "2",
    target: { kind: "lines", path: "src/old.ts", side: "old", start: 4, end: 4 },
    body: "Why remove this guard?",
  },
  {
    id: "3",
    target: {
      kind: "text",
      key: "group:cart:attention",
      label: "02 Cart totals · Risk",
      quote:
        "Totals now round per line [#7](source:t1).\nOld orders keep the old sum [chat](source:x1).",
    },
    body: "Add a test for an old order.",
  },
];

describe("commentsPrompt", () => {
  it("pins the change, lists each comment with where it points, and resolves citations", () => {
    const prompt = commentsPrompt(review, comments);
    assert.equal(prompt, commentsPrompt(review, comments, "full"));
    assert.match(prompt, /If this change is mine, fix each comment in the code\./);
    assert.match(prompt, /post each comment where the change is under review/);
    assert.ok(prompt.includes(`git diff --find-renames --find-copies ${mergeBaseSha} ${headSha}`));
    assert.ok(prompt.includes("Origin: git@github.com:acme/shop.git"));
    assert.ok(prompt.includes("### 1. `src/cart.ts:10-12`\n\nRename `total` to `subtotal`."));
    assert.ok(prompt.includes("### 2. `src/old.ts:4 (base)`\n\nWhy remove this guard?"));
    assert.ok(
      prompt.includes(
        "### 3. 02 Cart totals · Risk\n\n> Totals now round per line [#7](https://example.com/issues/7).\n> Old orders keep the old sum chat.\n\nAdd a test for an old order.",
      ),
    );
  });

  it("omits preamble, instructions, and git pin in comments-only mode", () => {
    const prompt = commentsPrompt(review, comments, "comments");
    assert.equal(
      prompt,
      [
        "### 1. `src/cart.ts:10-12`",
        "",
        "Rename `total` to `subtotal`.",
        "",
        "### 2. `src/old.ts:4 (base)`",
        "",
        "Why remove this guard?",
        "",
        "### 3. 02 Cart totals · Risk",
        "",
        "> Totals now round per line [#7](https://example.com/issues/7).",
        "> Old orders keep the old sum chat.",
        "",
        "Add a test for an old order.",
      ].join("\n"),
    );
    assert.equal(commentsPrompt(review, [], "comments"), "");
  });
});

describe("parseCommentsPromptMode", () => {
  it("defaults missing or unknown values to full and accepts comments", () => {
    assert.equal(parseCommentsPromptMode(null), "full");
    assert.equal(parseCommentsPromptMode(""), "full");
    assert.equal(parseCommentsPromptMode("full"), "full");
    assert.equal(parseCommentsPromptMode("brief"), "full");
    assert.equal(parseCommentsPromptMode("comments"), "comments");
  });
});

describe("parseStoredComments", () => {
  it("reads back what was stored and drops bad data", () => {
    assert.deepEqual(parseStoredComments(JSON.stringify(comments)), comments);
    assert.deepEqual(parseStoredComments(null), []);
    assert.deepEqual(parseStoredComments("{not json"), []);
    assert.deepEqual(parseStoredComments(JSON.stringify([{ id: "1", body: "no target" }])), []);
  });
});

// A renamed file: its base lines live at the old path.
const file = { path: "a.ts", oldPath: "old/a.ts" };

describe("lineTargetFromRange", () => {
  it("maps a gutter drag to one side, an ordered range, and that side's path", () => {
    assert.deepEqual(
      lineTargetFromRange(file, { start: 9, end: 5, side: "additions", endSide: "additions" }),
      { kind: "lines", path: "a.ts", side: "new", start: 5, end: 9 },
    );
    assert.deepEqual(lineTargetFromRange(file, { start: 3, end: 3, side: "deletions" }), {
      kind: "lines",
      path: "old/a.ts",
      side: "old",
      start: 3,
      end: 3,
    });
    // A drag from a deleted line to an added line keeps the last line only.
    assert.deepEqual(
      lineTargetFromRange(file, { start: 3, end: 7, side: "deletions", endSide: "additions" }),
      { kind: "lines", path: "a.ts", side: "new", start: 7, end: 7 },
    );
  });
});

describe("lineCommentsOn", () => {
  it("finds a file's comments on each side by that side's path", () => {
    const on = (path: string, side: "old" | "new"): ReviewComment => ({
      id: `${path}:${side}`,
      target: { kind: "lines", path, side, start: 1, end: 1 },
      body: "x",
    });
    const all = [on("a.ts", "new"), on("old/a.ts", "old"), on("a.ts", "old"), on("b.ts", "new")];
    assert.deepEqual(
      lineCommentsOn([...all, comments[2]!], file).map((comment) => comment.id),
      ["a.ts:new", "old/a.ts:old"],
    );
  });
});

describe("lineRangeLabel", () => {
  it("formats single and multi-line targets for both sides and casings", () => {
    assert.equal(lineRangeLabel({ side: "new", start: 5, end: 5 }), "Line 5");
    assert.equal(lineRangeLabel({ side: "new", start: 5, end: 8 }), "Lines 5–8");
    assert.equal(lineRangeLabel({ side: "old", start: 3, end: 3 }), "Base line 3");
    assert.equal(lineRangeLabel({ side: "old", start: 3, end: 6 }), "Base lines 3–6");
    assert.equal(lineRangeLabel({ side: "new", start: 5, end: 5 }, false), "line 5");
    assert.equal(lineRangeLabel({ side: "old", start: 3, end: 6 }, false), "base lines 3–6");
  });
});

describe("anchorLineInHunks", () => {
  const hunks = [
    { deletionStart: 1, deletionCount: 5, additionStart: 1, additionCount: 5 },
    { deletionStart: 20, deletionCount: 4, additionStart: 21, additionCount: 4 },
  ];

  it("keeps target.end when visible, clamps an overlapping block to its last visible line, and leaves disjoint targets untouched", () => {
    assert.equal(anchorLineInHunks(hunks, { side: "new", start: 2, end: 4 }), 4);
    // 10-line wrapped paragraph starting at line 1 whose hunk ends at line 5 anchors on line 5.
    assert.equal(anchorLineInHunks(hunks, { side: "new", start: 1, end: 10 }), 5);
    assert.equal(anchorLineInHunks(hunks, { side: "old", start: 1, end: 10 }), 5);
    // Range spanning both hunks anchors on the last visible line inside [start, end].
    assert.equal(anchorLineInHunks(hunks, { side: "new", start: 3, end: 22 }), 22);
    assert.equal(anchorLineInHunks(hunks, { side: "new", start: 3, end: 30 }), 24);
    // Wholly outside every hunk: returned unchanged so Pierre ignores it in unrelated slices.
    assert.equal(anchorLineInHunks(hunks, { side: "new", start: 12, end: 14 }), 14);
    // Across focus-sliced siblings, only the slice with the last overlapping line owns the comment.
    const cut1 = [{ deletionStart: 1, deletionCount: 2, additionStart: 1, additionCount: 2 }];
    const cut2 = [{ deletionStart: 9, deletionCount: 2, additionStart: 9, additionCount: 2 }];
    const allCuts = [...cut1, ...cut2];
    assert.equal(anchorLineInHunks(cut1, { side: "new", start: 1, end: 10 }, allCuts), undefined);
    assert.equal(anchorLineInHunks(cut2, { side: "new", start: 1, end: 10 }, allCuts), 10);
  });
});
