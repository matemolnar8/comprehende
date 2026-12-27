import { filesFromPayload, fileIndexAtHunk } from "./group-files.ts";
import assert from "node:assert/strict";
import { describe, it } from "vite-plus/test";

describe("filesFromPayload", () => {
  it("keeps lockfile line counts and gives a file with no hunks one navigation slot", () => {
    const files = filesFromPayload([
      {
        path: "package-lock.json",
        kind: "lockfile",
        status: "modified",
        patch: "",
        added: 12,
        removed: 4,
        complete: true,
        hunks: [],
      },
    ]);
    assert.equal(files[0]?.kind, "lockfile");
    assert.equal(files[0]?.added, 12);
    assert.equal(files[0]?.removed, 4);
    assert.equal(files[0]?.hunkCount, 1);
    assert.equal(files[0]?.complete, true);
    assert.equal(fileIndexAtHunk(files, 0), 0);
  });

  it("keeps complete false when the payload says the group is a subset", () => {
    const files = filesFromPayload([
      {
        path: "src/app.ts",
        kind: "text",
        status: "modified",
        patch: "diff --git a/src/app.ts b/src/app.ts\n",
        complete: false,
        hunks: [],
      },
    ]);
    assert.equal(files[0]?.complete, false);
  });
});
