import assert from "node:assert/strict";
import { describe, it } from "vite-plus/test";
import type { ReviewDocument } from "../schema/types.ts";
import { reviewPayload, type ReviewContext } from "./live.ts";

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
});
