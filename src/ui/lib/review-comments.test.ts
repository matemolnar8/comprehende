import assert from "node:assert/strict";
import { describe, it } from "vite-plus/test";
import {
  commentsPrompt,
  lineTargetFromRange,
  parseStoredComments,
  type ReviewComment,
} from "./review-comments.ts";

const baseSha = "a".repeat(40);
const headSha = "b".repeat(40);

const review = {
  repo: { name: "shop", origin: "git@github.com:acme/shop.git", root: "/work/shop" },
  resolved: {
    baseSha,
    headSha,
    baseRef: "main",
    headRef: "feature/cart",
    range: "main...feature/cart",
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
    assert.match(prompt, /If this change is mine, fix each comment in the code\./);
    assert.match(prompt, /post each comment where the change is under review/);
    assert.ok(prompt.includes(`git diff --find-renames ${baseSha} ${headSha}`));
    assert.ok(prompt.includes("Origin: git@github.com:acme/shop.git"));
    assert.ok(prompt.includes("### 1. `src/cart.ts:10-12`\n\nRename `total` to `subtotal`."));
    assert.ok(prompt.includes("### 2. `src/old.ts:4 (base)`\n\nWhy remove this guard?"));
    assert.ok(
      prompt.includes(
        "### 3. 02 Cart totals · Risk\n\n> Totals now round per line [#7](https://example.com/issues/7).\n> Old orders keep the old sum chat.\n\nAdd a test for an old order.",
      ),
    );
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

describe("lineTargetFromRange", () => {
  it("maps a gutter drag to one side and an ordered range", () => {
    assert.deepEqual(
      lineTargetFromRange("a.ts", { start: 9, end: 5, side: "additions", endSide: "additions" }),
      { kind: "lines", path: "a.ts", side: "new", start: 5, end: 9 },
    );
    assert.deepEqual(lineTargetFromRange("a.ts", { start: 3, end: 3, side: "deletions" }), {
      kind: "lines",
      path: "a.ts",
      side: "old",
      start: 3,
      end: 3,
    });
    // A drag from a deleted line to an added line keeps the last line only.
    assert.deepEqual(
      lineTargetFromRange("a.ts", { start: 3, end: 7, side: "deletions", endSide: "additions" }),
      { kind: "lines", path: "a.ts", side: "new", start: 7, end: 7 },
    );
  });
});
