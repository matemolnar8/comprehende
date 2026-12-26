import assert from "node:assert/strict";
import { describe, it } from "vite-plus/test";
import { hunkKey } from "../../schema/identity.ts";
import {
  areKeysViewed,
  fileViewedKeys,
  groupReadingFiles,
  parseViewed,
  serializeViewed,
  setKeysViewed,
  viewedStorageKey,
} from "./viewed-files.ts";

describe("viewed hunks", () => {
  it("keys storage by the review range", () => {
    assert.notEqual(viewedStorageKey("aaa", "bbb"), viewedStorageKey("aaa", "ccc"));
    assert.notEqual(viewedStorageKey("aaa", "bbb"), viewedStorageKey("ccc", "bbb"));
  });

  it("round-trips hunk keys", () => {
    const k1 = hunkKey({ path: "src/b.ts", oldStart: 1, newStart: 1 });
    const k2 = hunkKey({ path: "src/a.ts", oldStart: 5, newStart: 6 });
    const keys = new Set([k1, k2]);
    assert.deepEqual([...parseViewed(serializeViewed(keys))].sort(), [k1, k2].sort());
  });

  it("treats missing or invalid payloads as empty", () => {
    assert.equal(parseViewed(null).size, 0);
    assert.equal(parseViewed("").size, 0);
    assert.equal(parseViewed("{").size, 0);
    assert.equal(parseViewed('{"path":true}').size, 0);
    assert.equal(parseViewed("[1]").size, 0);
  });

  it("marks and unmarks keys without mutating the original set", () => {
    const k1 = hunkKey({ path: "src/a.ts", oldStart: 1, newStart: 1 });
    const k2 = hunkKey({ path: "src/a.ts", oldStart: 97, newStart: 97 });
    const k3 = hunkKey({ path: "src/b.ts", oldStart: 1, newStart: 1 });
    const original = new Set([k1]);
    const marked = setKeysViewed(original, [k2, k3], true);
    assert.deepEqual([...original], [k1]);
    assert.deepEqual([...marked].sort(), [k1, k2, k3].sort());
    const unmarked = setKeysViewed(marked, [k1, k3], false);
    assert.deepEqual([...unmarked], [k2]);
  });

  it("derives keys from live hunks and falls back to path when a file has no hunks", () => {
    assert.deepEqual(
      fileViewedKeys({
        path: "src/app.ts",
        hunks: [
          { path: "src/app.ts", oldStart: 1, newStart: 1 },
          { path: "src/app.ts", oldStart: 97, newStart: 97 },
        ],
      }),
      [
        hunkKey({ path: "src/app.ts", oldStart: 1, newStart: 1 }),
        hunkKey({ path: "src/app.ts", oldStart: 97, newStart: 97 }),
      ],
    );
    assert.deepEqual(
      fileViewedKeys({
        path: "src/moved.ts",
        hunks: [{ path: "src/moved.ts", oldPath: "src/old.ts", oldStart: 0, newStart: 0 }],
      }),
      [hunkKey({ path: "src/moved.ts", oldPath: "src/old.ts", oldStart: 0, newStart: 0 })],
    );
    assert.deepEqual(fileViewedKeys({ path: "pnpm-lock.yaml", hunks: [] }), ["pnpm-lock.yaml"]);
  });

  it("requires every key of a file to be viewed and rejects empty key lists", () => {
    const k1 = hunkKey({ path: "src/app.ts", oldStart: 1, newStart: 1 });
    const k2 = hunkKey({ path: "src/app.ts", oldStart: 97, newStart: 97 });
    assert.equal(areKeysViewed([], new Set([k1])), false);
    assert.equal(areKeysViewed([k1, k2], new Set([k1])), false);
    assert.equal(areKeysViewed([k1, k2], new Set([k1, k2])), true);
  });

  it("builds group reading files safely for own keys, lockfiles, and prototype names", () => {
    const k1 = hunkKey({ path: "src/app.ts", oldStart: 1, newStart: 1 });
    assert.deepEqual(
      groupReadingFiles({
        files: ["src/app.ts", "toString", "src/app.ts"],
        fileHunks: { "src/app.ts": [k1] },
      }),
      [
        { path: "src/app.ts", keys: [k1] },
        { path: "toString", keys: ["toString"] },
      ],
    );
    assert.deepEqual(groupReadingFiles({ files: ["pnpm-lock.yaml"] }), [
      { path: "pnpm-lock.yaml", keys: ["pnpm-lock.yaml"] },
    ]);
  });
});
