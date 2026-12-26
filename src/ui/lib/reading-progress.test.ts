import assert from "node:assert/strict";
import fc from "fast-check";
import { describe, it } from "vite-plus/test";
import { hunkKey } from "../../schema/identity.ts";
import {
  groupReadingFiles,
  readingCounts,
  readingStatus,
  reviewReadingFiles,
  skippedBinaryNote,
  type ReadingFile,
} from "./viewed-files.ts";

const file = (path: string, keys: readonly string[] = [path]): ReadingFile => ({ path, keys });

describe("reading progress", () => {
  it("counts unique paths and ignores marks outside the list", () => {
    const a1 = hunkKey({ path: "a.ts", oldStart: 1, newStart: 1 });
    const a2 = hunkKey({ path: "a.ts", oldStart: 20, newStart: 20 });
    const b1 = hunkKey({ path: "b.ts", oldStart: 1, newStart: 1 });
    assert.deepEqual(
      readingCounts(
        [file("a.ts", [a1]), file("b.ts", [b1]), file("a.ts", [a2])],
        new Set([a1, b1, "gone"]),
      ),
      {
        total: 2,
        viewed: 1,
        left: 1,
      },
    );
  });

  it("names viewed files out of the total, and a list the reader finished", () => {
    const some = readingStatus([file("a.ts"), file("b.ts"), file("c.ts")], new Set(["b.ts"]));
    assert.match(some?.label ?? "", /^1\D+3$/);
    assert.match(some?.filesLabel ?? "", /^1\b.*\b3 files\b/);

    const one = readingStatus([file("a.ts")], new Set());
    assert.match(one?.filesLabel ?? "", /\b1 file\b/);

    const done = readingStatus([file("a.ts")], new Set(["a.ts"]));
    assert.equal(done?.left, 0);
    assert.doesNotMatch(`${done?.label} ${done?.filesLabel}`, /\d/);
  });

  it("has no mark when there are no files", () => {
    assert.equal(readingStatus([], new Set(["a.ts"])), null);
    assert.deepEqual(readingCounts([], new Set()), { total: 0, viewed: 0, left: 0 });
  });

  it("keeps split-file progress isolated per group and requires every hunk for overall completion", () => {
    const app1 = hunkKey({ path: "src/app.ts", oldStart: 1, newStart: 1 });
    const app2 = hunkKey({ path: "src/app.ts", oldStart: 97, newStart: 97 });
    const test1 = hunkKey({ path: "src/app.test.ts", oldStart: 0, newStart: 1 });
    const img = hunkKey({ path: "assets/logo.png", oldStart: 0, newStart: 0 });
    const rename = hunkKey({
      path: "src/moved.ts",
      oldPath: "src/old.ts",
      oldStart: 0,
      newStart: 0,
    });

    const appGroup = { files: ["src/app.ts"], fileHunks: { "src/app.ts": [app1] } };
    const testGroup = {
      files: ["src/app.test.ts", "src/app.ts"],
      fileHunks: { "src/app.test.ts": [test1], "src/app.ts": [app2] },
    };
    const assetsGroup = {
      files: ["assets/logo.png", "src/moved.ts"],
      fileHunks: { "assets/logo.png": [img], "src/moved.ts": [rename] },
    };
    const review = {
      groups: [appGroup, testGroup, assetsGroup],
      unassigned: { files: [], fileHunks: {} },
      lockfiles: { files: ["pnpm-lock.yaml"] },
    };

    const overallFiles = reviewReadingFiles(review);
    assert.equal(overallFiles.length, 5);

    // Viewing src/app.ts in app marks app done, leaves app-test at 0/2, and leaves src/app.ts incomplete overall.
    const afterApp = new Set([app1]);
    assert.deepEqual(readingCounts(groupReadingFiles(appGroup), afterApp), {
      total: 1,
      viewed: 1,
      left: 0,
    });
    assert.deepEqual(readingCounts(groupReadingFiles(testGroup), afterApp), {
      total: 2,
      viewed: 0,
      left: 2,
    });
    assert.deepEqual(readingCounts(overallFiles, afterApp), { total: 5, viewed: 0, left: 5 });

    // Viewing the second hunk in app-test completes src/app.ts overall.
    const afterBothApp = new Set([app1, app2]);
    assert.deepEqual(readingCounts(groupReadingFiles(testGroup), afterBothApp), {
      total: 2,
      viewed: 1,
      left: 1,
    });
    assert.deepEqual(readingCounts(overallFiles, afterBothApp), { total: 5, viewed: 1, left: 4 });

    // Non-text files (image, pure rename, lockfile) complete cleanly alongside text files.
    const allViewed = new Set([app1, app2, test1, img, rename, "pnpm-lock.yaml"]);
    assert.deepEqual(readingCounts(overallFiles, allViewed), { total: 5, viewed: 5, left: 0 });
  });

  it("overall completion matches every group, unassigned, and lockfile being complete", () => {
    const hunkArb = fc.record({
      path: fc.constantFrom("a.ts", "b.ts", "c.ts", "img.png"),
      oldStart: fc.integer({ min: 0, max: 5 }),
      newStart: fc.integer({ min: 0, max: 5 }),
      groupIndex: fc.integer({ min: 0, max: 2 }),
    });
    fc.assert(
      fc.property(
        fc.array(hunkArb, { minLength: 1, maxLength: 12 }),
        fc.array(fc.constantFrom("pnpm-lock.yaml", "package-lock.json"), { maxLength: 2 }),
        fc.array(fc.boolean(), { minLength: 14, maxLength: 14 }),
        (rawHunks, lockfilePaths, picks) => {
          const buckets = [0, 1, 2].map(() => new Map<string, string[]>());
          for (const h of rawHunks) {
            const key = hunkKey(h);
            const map = buckets[h.groupIndex]!;
            const list = map.get(h.path) ?? [];
            if (!list.includes(key)) list.push(key);
            map.set(h.path, list);
          }
          const toGroup = (map: Map<string, string[]>) => ({
            files: [...map.keys()],
            fileHunks: Object.fromEntries(map),
          });
          const review = {
            groups: [toGroup(buckets[0]!), toGroup(buckets[1]!)],
            unassigned: toGroup(buckets[2]!),
            lockfiles: { files: [...new Set(lockfilePaths)] },
          };
          const allUnits = [...new Set([...rawHunks.map(hunkKey), ...review.lockfiles.files])];
          const viewed = new Set(allUnits.filter((_, i) => picks[i % picks.length]));
          const overall = readingCounts(reviewReadingFiles(review), viewed);
          const uniquePaths = new Set([
            ...review.groups.flatMap((g) => g.files),
            ...review.unassigned.files,
            ...review.lockfiles.files,
          ]);
          const everyBucketDone = [...review.groups, review.unassigned, review.lockfiles].every(
            (group) => readingCounts(groupReadingFiles(group), viewed).left === 0,
          );
          assert.equal(overall.total, uniquePaths.size);
          assert.equal(overall.viewed + overall.left, overall.total);
          assert.equal(overall.left === 0, everyBucketDone);
        },
      ),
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
