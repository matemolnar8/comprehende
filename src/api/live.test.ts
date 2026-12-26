import assert from "node:assert/strict";
import { describe, it } from "vite-plus/test";
import type { DiffFile, LiveHunk, ReviewDocument } from "../schema/types.ts";
import { listResources, reviewPayload, type ReviewContext } from "./live.ts";

describe("reviewPayload", () => {
  it("derives group sources from inline citations and preserves uncited explicit sources", () => {
    const document: ReviewDocument = {
      version: 1,
      source: { baseRef: "main", headRef: "HEAD" },
      size: "small",
      title: "Retry cap",
      summary: "Caps retries.",
      sources: [
        { id: "s1", kind: "ticket", label: "#24" },
        { id: "s2", kind: "pr", label: "PR #30" },
      ],
      groups: [
        {
          id: "inline-only",
          title: "Inline only",
          why: "[#24](source:s1) asks for a retry cap.",
          summary: "Caps retries at three attempts.",
          suggestedOrder: 0,
          hunkRefs: [],
        },
        {
          id: "merged",
          title: "Merged",
          summary: "Matches [#24](source:s1).",
          sources: ["s2"],
          suggestedOrder: 1,
          hunkRefs: [],
        },
      ],
    };
    const ctx: ReviewContext = {
      cwd: "/tmp/repo",
      document,
      repo: { name: "repo", root: "/tmp/repo", origin: null },
      resolved: {
        baseRef: "main",
        headRef: "HEAD",
        range: "main...HEAD",
        baseSha: "1".repeat(40),
        headSha: "2".repeat(40),
      },
      files: [],
      coverage: {
        totalHunks: 0,
        assignedHunks: 0,
        unassigned: [],
        stale: [],
        liveByPath: new Map(),
        groups: document.groups.map((group) => ({ group, hunks: [], dirHunks: [], stale: [] })),
      },
      staleCommentPins: [],
      mergeBaseSha: "1".repeat(40),
      commits: [],
      themes: [],
    };
    const payload = reviewPayload(ctx);
    assert.deepEqual(payload.groups[0]?.sources, ["s1"]);
    assert.deepEqual(payload.groups[1]?.sources, ["s2", "s1"]);
  });

  it("attaches bucket-split diff totals and per-group line counts from live git", () => {
    const codeHunk: LiveHunk = {
      path: "src/retry.ts",
      oldStart: 1,
      oldLines: 2,
      newStart: 1,
      newLines: 3,
      header: "@@ -1,2 +1,3 @@",
      patch: "",
      lines: [
        { kind: "del", oldNumber: 1, newNumber: null, text: "const max = 5;" },
        { kind: "add", oldNumber: null, newNumber: 1, text: "const max = 3;" },
        { kind: "add", oldNumber: null, newNumber: 2, text: "export { max };" },
      ],
    };
    const testHunk: LiveHunk = {
      path: "src/retry.test.ts",
      oldStart: 0,
      oldLines: 0,
      newStart: 1,
      newLines: 1,
      header: "@@ -0,0 +1,1 @@",
      patch: "",
      lines: [{ kind: "add", oldNumber: null, newNumber: 1, text: "test('caps at 3');" }],
    };
    const files: DiffFile[] = [
      {
        path: "src/retry.ts",
        status: "modified",
        binary: false,
        image: false,
        headerPatch: "",
        patch: "",
        hunks: [codeHunk],
      },
      {
        path: "src/retry.test.ts",
        status: "added",
        binary: false,
        image: false,
        headerPatch: "",
        patch: "",
        hunks: [testHunk],
      },
      {
        path: "src/moved.ts",
        oldPath: "src/old.ts",
        relocation: { kind: "rename", similarity: 100 },
        status: "renamed",
        binary: false,
        image: false,
        headerPatch: "",
        patch: "",
        hunks: [],
      },
    ];
    const document: ReviewDocument = {
      version: 1,
      source: { baseRef: "main", headRef: "HEAD" },
      size: "small",
      title: "Retry cap",
      summary: "Caps retries.",
      groups: [
        {
          id: "retry",
          title: "Retry",
          summary: "Caps retries.",
          suggestedOrder: 0,
          hunkRefs: [{ path: "src/retry.ts" }, { path: "src/retry.test.ts" }],
        },
        {
          id: "renames",
          title: "Renames",
          summary: "Moves old file.",
          suggestedOrder: 1,
          hunkRefs: [{ path: "src/moved.ts" }],
        },
      ],
    };
    const ctx: ReviewContext = {
      cwd: "/tmp/repo",
      document,
      repo: { name: "repo", root: "/tmp/repo", origin: null },
      resolved: {
        baseRef: "main",
        headRef: "HEAD",
        range: "main...HEAD",
        baseSha: "1".repeat(40),
        headSha: "2".repeat(40),
      },
      files,
      coverage: {
        totalHunks: 2,
        assignedHunks: 2,
        unassigned: [],
        stale: [],
        liveByPath: new Map(),
        groups: [
          { group: document.groups[0]!, hunks: [codeHunk, testHunk], dirHunks: [], stale: [] },
          { group: document.groups[1]!, hunks: [], dirHunks: [], stale: [] },
        ],
      },
      staleCommentPins: [],
      mergeBaseSha: "1".repeat(40),
      commits: [],
      themes: [],
    };
    const payload = reviewPayload(ctx);
    assert.deepEqual(payload.buckets, [
      { bucket: "code", files: 1, added: 2, removed: 1 },
      { bucket: "tests", files: 1, added: 1, removed: 0 },
      { bucket: "mechanical", files: 1, added: 0, removed: 0 },
    ]);
    assert.equal(payload.groups[0]?.added, 3);
    assert.equal(payload.groups[0]?.removed, 1);
    assert.equal(payload.groups[0]?.skippable, false);
    assert.equal(payload.groups[1]?.added, 0);
    assert.equal(payload.groups[1]?.removed, 0);
    assert.equal(payload.groups[1]?.skippable, false);
  });

  it("flags mechanical and mirror groups as skippable from live git", () => {
    const mirrorHunk = (path: string): LiveHunk => ({
      path,
      oldStart: 1,
      oldLines: 1,
      newStart: 1,
      newLines: 1,
      header: "@@ -1 +1 @@",
      patch: "",
      lines: [
        { kind: "del", oldNumber: 1, newNumber: null, text: "old" },
        { kind: "add", oldNumber: null, newNumber: 1, text: "new" },
      ],
    });
    const renameHunk: LiveHunk = {
      path: "lib/moved.ts",
      oldStart: 0,
      oldLines: 0,
      newStart: 0,
      newLines: 0,
      header: "",
      patch: "",
      lines: [],
    };
    const m1 = mirrorHunk("a/copy.md");
    const m2 = mirrorHunk("b/copy.md");
    const files: DiffFile[] = [
      {
        path: "lib/moved.ts",
        oldPath: "src/moved.ts",
        relocation: { kind: "rename", similarity: 100 },
        status: "renamed",
        binary: false,
        image: false,
        headerPatch: "",
        patch: "",
        hunks: [renameHunk],
      },
      {
        path: "a/copy.md",
        status: "modified",
        binary: false,
        image: false,
        headerPatch: "",
        patch: "",
        hunks: [m1],
      },
      {
        path: "b/copy.md",
        status: "modified",
        binary: false,
        image: false,
        headerPatch: "",
        patch: "",
        hunks: [m2],
      },
    ];
    const document: ReviewDocument = {
      version: 1,
      source: { baseRef: "main", headRef: "HEAD" },
      size: "small",
      title: "Mechanical and mirror",
      summary: "Relocates and syncs copies.",
      groups: [
        {
          id: "relocations",
          title: "Relocations",
          summary: "Pure rename.",
          suggestedOrder: 0,
          hunkRefs: [{ path: "lib/moved.ts" }],
        },
        {
          id: "synced-docs",
          title: "Synced copies",
          summary: "Same edit in two places.",
          suggestedOrder: 1,
          hunkRefs: [{ path: "a/copy.md" }, { path: "b/copy.md" }],
        },
      ],
    };
    const ctx: ReviewContext = {
      cwd: "/tmp/repo",
      document,
      repo: { name: "repo", root: "/tmp/repo", origin: null },
      resolved: {
        baseRef: "main",
        headRef: "HEAD",
        range: "main...HEAD",
        baseSha: "1".repeat(40),
        headSha: "2".repeat(40),
      },
      files,
      coverage: {
        totalHunks: 3,
        assignedHunks: 3,
        unassigned: [],
        stale: [],
        liveByPath: new Map(),
        groups: [
          { group: document.groups[0]!, hunks: [renameHunk], dirHunks: [], stale: [] },
          { group: document.groups[1]!, hunks: [m1, m2], dirHunks: [], stale: [] },
        ],
      },
      staleCommentPins: [],
      mergeBaseSha: "1".repeat(40),
      commits: [],
      themes: [],
    };
    const payload = reviewPayload(ctx);
    assert.equal(payload.groups[0]?.skippable, true);
    assert.equal(payload.groups[1]?.skippable, true);
  });

  it("ignores mechanical or mirror group ids when live git contains logic files, and treats generated files as skippable", () => {
    const logicHunk: LiveHunk = {
      path: "src/core.ts",
      oldStart: 1,
      oldLines: 1,
      newStart: 1,
      newLines: 1,
      header: "@@ -1 +1 @@",
      patch: "",
      lines: [
        { kind: "del", oldNumber: 1, newNumber: null, text: "return 1;" },
        { kind: "add", oldNumber: null, newNumber: 1, text: "return 2;" },
      ],
    };
    const generatedHunk: LiveHunk = {
      path: "src/schema/review.schema.json",
      oldStart: 1,
      oldLines: 1,
      newStart: 1,
      newLines: 1,
      header: "@@ -1 +1 @@",
      patch: "",
      lines: [
        { kind: "del", oldNumber: 1, newNumber: null, text: "{}" },
        { kind: "add", oldNumber: null, newNumber: 1, text: '{"v":1}' },
      ],
    };
    const files: DiffFile[] = [
      {
        path: "src/core.ts",
        status: "modified",
        binary: false,
        image: false,
        headerPatch: "",
        patch: "",
        hunks: [logicHunk],
      },
      {
        path: "src/schema/review.schema.json",
        status: "modified",
        binary: false,
        image: false,
        generated: true,
        headerPatch: "",
        patch: "",
        hunks: [generatedHunk],
      },
    ];
    const document: ReviewDocument = {
      version: 1,
      source: { baseRef: "main", headRef: "HEAD" },
      size: "small",
      title: "Live git wins for skippable",
      summary: "Logic stays unskippable even under a mechanical id.",
      groups: [
        {
          id: "mechanical",
          title: "Misnamed logic group",
          summary: "Contains real code.",
          suggestedOrder: 0,
          hunkRefs: [{ path: "src/core.ts" }],
        },
        {
          id: "schema-output",
          title: "Generated schema",
          summary: "Generated output.",
          suggestedOrder: 1,
          hunkRefs: [{ path: "src/schema/review.schema.json" }],
        },
      ],
    };
    const ctx: ReviewContext = {
      cwd: "/tmp/repo",
      document,
      repo: { name: "repo", root: "/tmp/repo", origin: null },
      resolved: {
        baseRef: "main",
        headRef: "HEAD",
        range: "main...HEAD",
        baseSha: "1".repeat(40),
        headSha: "2".repeat(40),
      },
      files,
      coverage: {
        totalHunks: 2,
        assignedHunks: 2,
        unassigned: [],
        stale: [],
        liveByPath: new Map(),
        groups: [
          { group: document.groups[0]!, hunks: [logicHunk], dirHunks: [], stale: [] },
          { group: document.groups[1]!, hunks: [generatedHunk], dirHunks: [], stale: [] },
        ],
      },
      staleCommentPins: [],
      mergeBaseSha: "1".repeat(40),
      commits: [],
      themes: [],
    };
    const payload = reviewPayload(ctx);
    assert.equal(payload.groups[0]?.skippable, false);
    assert.equal(payload.groups[1]?.skippable, true);
    assert.deepEqual(payload.buckets, [
      { bucket: "code", files: 1, added: 1, removed: 1 },
      { bucket: "mechanical", files: 1, added: 1, removed: 1 },
    ]);
  });
});

describe("listResources", () => {
  it("omits blame snapshots for lockfiles, generated files, binary files, and pure relocations while keeping blame for normal files", () => {
    const hunk = (path: string): LiveHunk => ({
      path,
      oldStart: 1,
      oldLines: 1,
      newStart: 1,
      newLines: 1,
      header: "@@ -1 +1 @@",
      patch: "",
      lines: [
        { kind: "del", oldNumber: 1, newNumber: null, text: "a" },
        { kind: "add", oldNumber: null, newNumber: 1, text: "b" },
      ],
    });
    const files: DiffFile[] = [
      {
        path: "src/app.ts",
        status: "modified",
        binary: false,
        image: false,
        headerPatch: "",
        patch: "",
        hunks: [hunk("src/app.ts")],
      },
      {
        path: "pnpm-lock.yaml",
        status: "modified",
        binary: false,
        image: false,
        headerPatch: "",
        patch: "",
        hunks: [],
      },
      {
        path: "src/routeTree.gen.ts",
        status: "modified",
        binary: false,
        image: false,
        generated: true,
        headerPatch: "",
        patch: "",
        hunks: [hunk("src/routeTree.gen.ts")],
      },
      {
        path: "lib/moved.ts",
        oldPath: "src/moved.ts",
        relocation: { kind: "rename", similarity: 100 },
        status: "renamed",
        binary: false,
        image: false,
        headerPatch: "",
        patch: "",
        hunks: [],
      },
      {
        path: "assets/data.bin",
        status: "added",
        binary: true,
        image: false,
        headerPatch: "",
        patch: "",
        hunks: [],
      },
    ];
    const document: ReviewDocument = {
      version: 1,
      source: { baseRef: "main", headRef: "HEAD" },
      size: "small",
      title: "Mixed files",
      summary: "Summary.",
      groups: [],
    };
    const ctx: ReviewContext = {
      cwd: "/tmp/repo",
      document,
      repo: { name: "repo", root: "/tmp/repo", origin: null },
      resolved: {
        baseRef: "main",
        headRef: "HEAD",
        range: "main...HEAD",
        baseSha: "1".repeat(40),
        headSha: "2".repeat(40),
      },
      files,
      coverage: {
        totalHunks: 0,
        assignedHunks: 0,
        unassigned: [],
        stale: [],
        liveByPath: new Map(),
        groups: [],
      },
      staleCommentPins: [],
      mergeBaseSha: "1".repeat(40),
      commits: [],
      themes: [],
    };

    const resources = listResources(ctx);
    const blamePaths = [...new Set(resources.filter((r) => r.kind === "blame").map((r) => r.path))];
    assert.deepEqual(blamePaths, ["src/app.ts"]);
    assert.ok(resources.some((r) => r.kind === "patch" && r.path === "pnpm-lock.yaml"));
    assert.ok(resources.some((r) => r.kind === "file" && r.path === "lib/moved.ts"));
  });
});
