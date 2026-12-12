import assert from "node:assert/strict";
import { describe, it } from "vite-plus/test";
import type { ReviewDocument } from "../schema/types.ts";
import { reviewPayload, type ReviewContext } from "./live.ts";

function makeContext(document: ReviewDocument): ReviewContext {
  return {
    cwd: "/tmp/repo",
    document,
    repo: { name: "repo", root: "/tmp/repo", origin: null },
    resolved: {
      baseRef: "main",
      headRef: "HEAD",
      range: "main...HEAD",
      baseSha: "1111111111111111111111111111111111111111",
      headSha: "2222222222222222222222222222222222222222",
    },
    files: [],
    coverage: {
      totalHunks: 0,
      assignedHunks: 0,
      unassigned: [],
      stale: [],
      groups: document.groups.map((group) => ({
        group,
        hunks: [],
        dirHunks: [],
        stale: [],
      })),
    },
    staleCommentPins: [],
    mergeBaseSha: "1111111111111111111111111111111111111111",
    commits: [],
    themes: [],
  };
}

describe("reviewPayload", () => {
  it("derives group sources from inline citations when group.sources is omitted", () => {
    const payload = reviewPayload(
      makeContext({
        version: 1,
        source: { baseRef: "main", headRef: "HEAD" },
        size: "small",
        title: "Retry cap",
        summary: "Caps retries.",
        sources: [{ id: "s1", kind: "ticket", label: "#24" }],
        groups: [
          {
            id: "retry",
            title: "Retry cap",
            why: "[#24](source:s1) asks for a retry cap.",
            summary: "Caps retries at three attempts.",
            suggestedOrder: 0,
            hunkRefs: [],
          },
        ],
      }),
    );
    assert.deepEqual(payload.groups[0]?.sources, ["s1"]);
  });

  it("combines explicit uncited group.sources with inline citations without duplicates", () => {
    const payload = reviewPayload(
      makeContext({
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
            id: "retry",
            title: "Retry cap",
            why: "[#24](source:s1) asks for a retry cap.",
            summary: "Caps retries at three attempts, per [#24](source:s1).",
            sources: ["s2"],
            suggestedOrder: 0,
            hunkRefs: [],
          },
        ],
      }),
    );
    assert.deepEqual(payload.groups[0]?.sources, ["s2", "s1"]);
  });
});
