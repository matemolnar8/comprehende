import assert from "node:assert/strict";
import { describe, it } from "vite-plus/test";
import {
  readingCounts,
  readingStatus,
  reviewReadingPaths,
  skippedBinaryNote,
} from "./reading-progress.ts";

describe("reading progress", () => {
  it("counts unique paths and ignores marks outside the list", () => {
    assert.deepEqual(readingCounts(["a.ts", "b.ts", "a.ts"], new Set(["b.ts", "gone.ts"])), {
      total: 2,
      viewed: 1,
      left: 1,
    });
  });

  it("names viewed files out of the total, and a list the reader finished", () => {
    const half = readingStatus(["a.ts", "b.ts"], new Set(["b.ts"]));
    assert.match(half?.filesLabel ?? "", /\b1\b.*\b2 files\b/);

    const one = readingStatus(["a.ts"], new Set());
    assert.match(one?.filesLabel ?? "", /\b1 file\b/);

    const done = readingStatus(["a.ts"], new Set(["a.ts"]));
    assert.equal(done?.left, 0);
    assert.doesNotMatch(`${done?.label} ${done?.filesLabel}`, /\d/);
  });

  it("has no mark when there are no files", () => {
    assert.equal(readingStatus([], new Set(["a.ts"])), null);
    assert.deepEqual(readingCounts([], new Set()), { total: 0, viewed: 0, left: 0 });
  });

  it("unions group, unassigned, and lockfile paths once", () => {
    assert.deepEqual(
      reviewReadingPaths({
        groups: [{ files: ["a.ts", "b.ts"] }, { files: ["b.ts"] }],
        unassigned: { files: ["c.ts"] },
        lockfiles: { files: ["package-lock.json", "a.ts"] },
      }),
      ["a.ts", "b.ts", "c.ts", "package-lock.json"],
    );
  });

  it("names skipped binaries and ignores other skip reasons", () => {
    assert.equal(
      skippedBinaryNote([
        { path: "assets/dot.bin", reason: "binary" },
        { path: "pnpm-lock.yaml", reason: "lockfile" },
      ]),
      "assets/dot.bin",
    );
    assert.equal(skippedBinaryNote([{ path: "pnpm-lock.yaml", reason: "lockfile" }]), null);
  });
});
