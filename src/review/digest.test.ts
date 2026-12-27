import assert from "node:assert/strict";
import { describe, it } from "vite-plus/test";
import {
  buildDigest,
  formatBucketStats,
  formatDigest,
  isMechanicalFile,
  summarizeBuckets,
  type DigestFile,
} from "./digest.ts";
import type { DiffFile, LiveHunk } from "../schema/types.ts";

function hunk(
  path: string,
  oldStart: number,
  newStart: number,
  lines: LiveHunk["lines"],
): LiveHunk {
  return {
    path,
    oldStart,
    oldLines: lines.length,
    newStart,
    newLines: lines.length,
    header: "x",
    lines,
    patch: "",
  };
}

function add(text: string, n = 1): LiveHunk["lines"][number] {
  return { kind: "add", oldNumber: null, newNumber: n, text };
}

function del(text: string, n = 1): LiveHunk["lines"][number] {
  return { kind: "del", oldNumber: n, newNumber: null, text };
}

function file(path: string, hunks: LiveHunk[], extra: Partial<DiffFile> = {}): DiffFile {
  return {
    path,
    status: "modified",
    binary: false,
    image: false,
    headerPatch: "",
    patch: "",
    hunks,
    ...extra,
  };
}

describe("buildDigest", () => {
  it("classifies test, docs, and logic files and pairs tests", () => {
    const digest = buildDigest([
      file("src/auth/session.ts", [
        hunk("src/auth/session.ts", 1, 1, [add("export function setSessionCookie() {}")]),
      ]),
      file("src/auth/session.test.ts", [hunk("src/auth/session.test.ts", 0, 1, [add("test()")])]),
      file("README.md", [hunk("README.md", 1, 1, [add("docs")])]),
    ]);
    assert.equal(digest.totalHunks, 3);
    assert.equal(digest.files[0]?.kind, "logic");
    assert.deepEqual(digest.files[0]?.hunks[0]?.symbols, ["setSessionCookie"]);
    assert.equal(digest.files[1]?.kind, "test");
    assert.equal(digest.files[1]?.pairsWith, "src/auth/session");
    assert.equal(digest.files[2]?.kind, "docs");
  });

  it("emits pairsWith only when a matching non-test file exists in the same directory", () => {
    const digest = buildDigest([
      file("src/flask/testing.py", [
        hunk("src/flask/testing.py", 1, 1, [add("def client(): pass")]),
      ]),
      file("tests/test_testing.py", [
        hunk("tests/test_testing.py", 1, 1, [add("def test_x(): pass")]),
      ]),
      file("src/flask/helpers.py", [
        hunk("src/flask/helpers.py", 1, 1, [add("def helper(): pass")]),
      ]),
      file("src/flask/test_helpers.py", [
        hunk("src/flask/test_helpers.py", 1, 1, [add("def test_h(): pass")]),
      ]),
      file("src/only.test.ts", [hunk("src/only.test.ts", 1, 1, [add("test()")])]),
      file("src/only.spec.ts", [hunk("src/only.spec.ts", 1, 1, [add("test()")])]),
      file("src/Button.module.css", [hunk("src/Button.module.css", 1, 1, [add(".btn {}")])]),
      file("src/Button.stories.tsx", [hunk("src/Button.stories.tsx", 1, 1, [add("export {}")])]),
      file("src/Button.test.tsx", [hunk("src/Button.test.tsx", 1, 1, [add("test()")])]),
      file("src/types.d.ts", [hunk("src/types.d.ts", 1, 1, [add("export type T = 1;")])]),
      file("src/types.test.ts", [hunk("src/types.test.ts", 1, 1, [add("test()")])]),
      file("docs/guide.md", [hunk("docs/guide.md", 1, 1, [add("# Guide")])]),
      file("docs/guide.test.ts", [hunk("docs/guide.test.ts", 1, 1, [add("test()")])]),
    ]);
    const byPath = new Map(digest.files.map((item) => [item.path, item]));
    assert.equal(byPath.get("tests/test_testing.py")?.pairsWith, undefined);
    assert.equal(byPath.get("src/flask/test_helpers.py")?.pairsWith, "src/flask/helpers");
    assert.equal(byPath.get("src/only.test.ts")?.pairsWith, undefined);
    assert.equal(byPath.get("src/only.spec.ts")?.pairsWith, undefined);
    assert.equal(byPath.get("src/Button.test.tsx")?.pairsWith, undefined);
    assert.equal(byPath.get("src/types.test.ts")?.pairsWith, "src/types");
    assert.equal(byPath.get("docs/guide.test.ts")?.pairsWith, undefined);

    const text = formatDigest(digest, "base...head");
    assert.equal(text.includes("pairs with tests/testing"), false);
    assert.match(text, /src\/flask\/test_helpers\.py .* pairs with src\/flask\/helpers\.\*/);
  });

  it("classes a file git flagged as generated before its path says test or docs", () => {
    const digest = buildDigest([
      file("api/client.gen.ts", [hunk("api/client.gen.ts", 1, 1, [add("x")])]),
      file("docs/api.md", [hunk("docs/api.md", 1, 1, [add("x")])], { generated: true }),
    ]);
    assert.equal(digest.files[0]?.kind, "generated");
    assert.equal(digest.files[1]?.kind, "generated");
    assert.ok(digest.files.every(isMechanicalFile));
  });

  it("marks pure moves and files with the same change", () => {
    const moved = hunk("b.ts", 1, 5, [
      { ...del("const value = 42;", 1), moved: { path: "a.ts", line: 9 } },
      { ...add("const value = 42;", 5), moved: { path: "a.ts", line: 9 } },
    ]);
    const digest = buildDigest([
      file("a.ts", [hunk("a.ts", 9, 9, [del("const value = 42;", 9)])]),
      file("b.ts", [moved]),
      file("x/SKILL.md", [hunk("x/SKILL.md", 1, 1, [add("same")])]),
      file("y/SKILL.md", [hunk("y/SKILL.md", 1, 1, [add("same")])]),
    ]);
    assert.equal(digest.files[1]?.kind, "move");
    assert.equal(digest.files[3]?.mirrorOf, "x/SKILL.md");
    assert.equal(digest.files[2]?.mirrorOf, undefined);
  });

  it("marks mirrors by each file's own lines when a binary is skipped", () => {
    const digest = buildDigest([
      file("dot.bin", [], { binary: true }),
      file("x/SKILL.md", [hunk("x/SKILL.md", 1, 1, [add("same")])]),
      file("y/SKILL.md", [hunk("y/SKILL.md", 1, 1, [add("same")])]),
      file("z/other.md", [hunk("z/other.md", 1, 1, [add("unique")])]),
    ]);
    assert.equal(digest.files[1]?.mirrorOf, "x/SKILL.md");
    assert.equal(digest.files[2]?.mirrorOf, undefined);
  });

  it("prefers pure rename over test and skips binaries", () => {
    const digest = buildDigest([
      file("a.test.ts", [], {
        oldPath: "b.test.ts",
        status: "renamed",
        relocation: { kind: "rename" },
      }),
      file("dot.bin", [], { binary: true }),
    ]);
    assert.equal(digest.files.length, 1);
    assert.equal(digest.files[0]?.kind, "rename");
    assert.equal(isMechanicalFile(digest.files[0] as DigestFile), true);
  });

  it("classifies pure copies as copy and edited renames/copies by content kind", () => {
    const digest = buildDigest([
      file("src/copy.ts", [], {
        oldPath: "src/orig.ts",
        status: "renamed",
        relocation: { kind: "copy", similarity: 100 },
      }),
      file("src/edited-rename.ts", [hunk("src/edited-rename.ts", 1, 1, [del("a"), add("b")])], {
        oldPath: "src/old.ts",
        status: "renamed",
        relocation: { kind: "rename", similarity: 70 },
      }),
      file("src/edited-rename.test.ts", [hunk("src/edited-rename.test.ts", 1, 1, [add("it()")])], {
        oldPath: "src/old.test.ts",
        status: "renamed",
        relocation: { kind: "rename", similarity: 80 },
      }),
      file("docs/edited.md", [hunk("docs/edited.md", 1, 1, [add("note")])], {
        oldPath: "docs/old.md",
        status: "renamed",
        relocation: { kind: "rename", similarity: 85 },
      }),
      file("src/edited-copy.ts", [hunk("src/edited-copy.ts", 1, 1, [add("extra")])], {
        oldPath: "src/orig.ts",
        status: "renamed",
        relocation: { kind: "copy", similarity: 90 },
      }),
      file("schema/out.schema.json", [hunk("schema/out.schema.json", 1, 1, [add('"a": 1')])], {
        oldPath: "schema/old.schema.json",
        status: "renamed",
        relocation: { kind: "rename", similarity: 60 },
        generated: true,
      }),
    ]);

    const byPath = new Map(digest.files.map((item) => [item.path, item]));
    const pureCopy = byPath.get("src/copy.ts");
    const editedRename = byPath.get("src/edited-rename.ts");
    const editedTest = byPath.get("src/edited-rename.test.ts");
    const editedDocs = byPath.get("docs/edited.md");
    const editedCopy = byPath.get("src/edited-copy.ts");
    const editedGen = byPath.get("schema/out.schema.json");
    assert.ok(pureCopy && editedRename && editedTest && editedDocs && editedCopy && editedGen);

    assert.equal(pureCopy.kind, "copy");
    assert.equal(pureCopy.oldPath, "src/orig.ts");
    assert.equal(isMechanicalFile(pureCopy), true);

    assert.equal(editedRename.kind, "logic");
    assert.equal(editedRename.oldPath, "src/old.ts");
    assert.equal(isMechanicalFile(editedRename), false);

    assert.equal(editedTest.kind, "test");
    assert.equal(editedTest.pairsWith, "src/edited-rename");
    assert.equal(isMechanicalFile(editedTest), false);

    assert.equal(editedDocs.kind, "docs");
    assert.equal(isMechanicalFile(editedDocs), false);

    assert.equal(editedCopy.kind, "logic");
    assert.equal(editedCopy.oldPath, "src/orig.ts");
    assert.equal(isMechanicalFile(editedCopy), false);

    assert.equal(editedGen.kind, "generated");
    assert.equal(isMechanicalFile(editedGen), true);

    const text = formatDigest(digest, "base...head");
    assert.match(text, /- src\/copy\.ts · renamed \+0\/-0 · copy · was src\/orig\.ts/);
    assert.match(text, /- src\/edited-rename\.ts · renamed \+1\/-1 · logic · was src\/old\.ts/);
    assert.match(text, /- src\/edited-copy\.ts · renamed \+1\/-0 · logic · was src\/orig\.ts/);
  });

  it("collapses a directory of mechanical files with pure renames into one ref", () => {
    const names = ["a", "b", "c", "d", "e"];
    const digest = buildDigest([
      ...names.map((name) =>
        file(`snapshots/linux/${name}.png`, [], {
          oldPath: `snapshots/${name}.png`,
          status: "renamed",
          relocation: { kind: "rename" },
        }),
      ),
      file("snapshots/linux/f.png", [hunk("snapshots/linux/f.png", 0, 1, [add("x")])], {
        status: "added",
      }),
      file("src/app.ts", [hunk("src/app.ts", 1, 1, [add("x")])]),
    ]);
    assert.deepEqual(digest.dirs, [
      { dir: "snapshots/linux/", renames: 5, move: { from: "snapshots/", to: "snapshots/linux/" } },
    ]);
    const text = formatDigest(digest, "base...head");
    assert.match(
      text,
      /- snapshots\/linux\/ · 5 files renamed \+0\/-0 · rename · moved from snapshots\/ to snapshots\/linux\//,
    );
    assert.match(text, /- snapshots\/linux\/f\.png · added/);
    assert.equal(text.includes("snapshots/linux/a.png"), false);
  });

  it("marks a new file that replaces a deleted one and keeps it out of the directory ref", () => {
    const names = ["a", "b", "c", "d", "e"];
    const digest = buildDigest([
      ...names.map((name) =>
        file(`snapshots/linux/${name}.png`, [], {
          oldPath: `snapshots/${name}.png`,
          status: "renamed",
          relocation: { kind: "rename" },
        }),
      ),
      file("snapshots/linux/f.png", [], { status: "added" }),
      file("snapshots/f.png", [], { status: "deleted" }),
      file("snapshots/linux/g.png", [], { status: "added" }),
      file("a/index.ts", [], { status: "added" }),
      file("b/index.ts", [], { status: "added" }),
      file("old/index.ts", [], { status: "deleted" }),
    ]);
    const byPath = new Map(digest.files.map((item) => [item.path, item]));
    assert.equal(byPath.get("snapshots/linux/f.png")?.replaces, "snapshots/f.png");
    assert.equal(byPath.get("snapshots/linux/g.png")?.replaces, undefined);
    assert.equal(byPath.get("snapshots/f.png")?.replacedBy, "snapshots/linux/f.png");
    assert.equal(byPath.get("a/index.ts")?.replaces, undefined);
    assert.equal(byPath.get("b/index.ts")?.replaces, undefined);
    assert.equal(byPath.get("old/index.ts")?.replacedBy, undefined);
    assert.equal(isMechanicalFile(byPath.get("snapshots/f.png") as DigestFile), false);
    assert.equal(isMechanicalFile(byPath.get("snapshots/linux/f.png") as DigestFile), false);
    assert.equal(isMechanicalFile(byPath.get("snapshots/linux/g.png") as DigestFile), true);
    assert.deepEqual(
      digest.dirs.map((dir) => dir.dir),
      ["snapshots/linux/"],
    );
    assert.match(
      formatDigest(digest, "base...head"),
      /- snapshots\/linux\/f\.png · added \+0\/-0 · generated · replaces snapshots\/f\.png, not a move/,
    );
    assert.match(
      formatDigest(digest, "base...head"),
      /- snapshots\/f\.png · deleted \+0\/-0 · generated · replaced by snapshots\/linux\/f\.png, not a move/,
    );
  });

  it("keeps per-file lines when a directory also holds logic", () => {
    const digest = buildDigest([
      ...["a", "b", "c", "d", "e"].map((name) =>
        file(`lib/${name}.ts`, [], {
          oldPath: `old/${name}.ts`,
          status: "renamed",
          relocation: { kind: "rename" },
        }),
      ),
      file("lib/index.ts", [hunk("lib/index.ts", 1, 1, [add("export {}")])]),
    ]);
    assert.deepEqual(digest.dirs, []);
  });

  it("prints one line per file", () => {
    const text = formatDigest(
      buildDigest([file("a.ts", [hunk("a.ts", 3, 4, [add("new"), del("old")])])]),
      "base...head",
    );
    assert.match(text, /# Digest base\.\.\.head — 1 file, 1 hunk/);
    assert.match(text, /- a\.ts · modified \+1\/-1 · logic/);
  });

  it("prints moved provenance for pure cross-file moves", () => {
    const delLines = Array.from({ length: 6 }, (_, i) => ({
      ...del(`const movedLine${i} = ${i};`, i + 1),
      moved: { path: "src/b.ts", line: i + 1 },
    }));
    const addLines = Array.from({ length: 6 }, (_, i) => ({
      ...add(`const movedLine${i} = ${i};`, i + 1),
      moved: { path: "src/a.ts", line: i + 1 },
    }));
    const digest = buildDigest([
      file("src/a.ts", [hunk("src/a.ts", 1, 1, delLines)]),
      file("src/b.ts", [hunk("src/b.ts", 0, 1, addLines)], { status: "added" }),
    ]);
    assert.deepEqual(digest.files[0]?.movedTo, [{ path: "src/b.ts", lines: 6 }]);
    assert.deepEqual(digest.files[1]?.movedFrom, [{ path: "src/a.ts", lines: 6 }]);
    const text = formatDigest(digest, "base...head");
    assert.match(text, /- src\/a\.ts · modified \+0\/-6 · move · moved to src\/b\.ts/);
    assert.match(text, /- src\/b\.ts · added \+6\/-0 · move · moved from src\/a\.ts/);
  });

  it("prints partial move provenance when moved lines meet threshold", () => {
    const removedMoved = Array.from({ length: 20 }, (_, i) => ({
      ...del(`const helperLine${i} = ${i};`, i + 10),
      moved: { path: "src/b.ts", line: i + 1 },
    }));
    const addedMoved = Array.from({ length: 20 }, (_, i) => ({
      ...add(`const helperLine${i} = ${i};`, i + 1),
      moved: { path: "src/a.ts", line: i + 10 },
    }));
    const digest = buildDigest([
      file("src/a.ts", [
        hunk("src/a.ts", 10, 10, [add('import { helper } from "./b.ts";', 1), ...removedMoved]),
      ]),
      file(
        "src/b.ts",
        [
          hunk("src/b.ts", 0, 1, [
            ...addedMoved,
            add("const extra1 = 1;", 21),
            add("const extra2 = 2;", 22),
            add("const extra3 = 3;", 23),
          ]),
        ],
        { status: "added" },
      ),
    ]);
    const text = formatDigest(digest, "base...head");
    assert.match(
      text,
      /- src\/a\.ts · modified \+1\/-20 · logic · 20\/20 removed lines moved to src\/b\.ts/,
    );
    assert.match(
      text,
      /- src\/b\.ts · added \+23\/-0 · logic · 20\/23 added lines moved from src\/a\.ts/,
    );
  });

  it("stays quiet for small non-move edits below threshold", () => {
    const digest = buildDigest([
      file("src/a.ts", [
        hunk("src/a.ts", 1, 1, [
          ...Array.from({ length: 5 }, (_, i) => ({
            ...del(`const smallLine${i} = ${i};`, i + 1),
            moved: { path: "src/b.ts", line: i + 1 },
          })),
          add("const replaced = true;", 1),
        ]),
      ]),
      file("src/b.ts", [
        hunk("src/b.ts", 1, 1, [
          ...Array.from({ length: 5 }, (_, i) => ({
            ...add(`const smallLine${i} = ${i};`, i + 1),
            moved: { path: "src/a.ts", line: i + 1 },
          })),
          add("const extra = true;", 6),
        ]),
      ]),
    ]);
    const text = formatDigest(digest, "base...head");
    assert.equal(text.includes("moved from"), false);
    assert.equal(text.includes("moved to"), false);
  });

  it("caps multi-peer provenance to top two paths and ignores intra-file moves", () => {
    const splitDel = [
      ...Array.from({ length: 12 }, (_, i) => ({
        ...del(`const partA${i} = ${i};`, i + 1),
        moved: { path: "src/p1.ts", line: i + 1 },
      })),
      ...Array.from({ length: 10 }, (_, i) => ({
        ...del(`const partB${i} = ${i};`, i + 13),
        moved: { path: "src/p2.ts", line: i + 1 },
      })),
      ...Array.from({ length: 8 }, (_, i) => ({
        ...del(`const partC${i} = ${i};`, i + 23),
        moved: { path: "src/p3.ts", line: i + 1 },
      })),
    ];
    const intra = hunk("src/self.ts", 1, 1, [
      ...Array.from({ length: 12 }, (_, i) => ({
        ...del(`const selfLine${i} = ${i};`, i + 1),
        moved: { path: "src/self.ts", line: i + 20 },
      })),
      ...Array.from({ length: 12 }, (_, i) => ({
        ...add(`const selfLine${i} = ${i};`, i + 20),
        moved: { path: "src/self.ts", line: i + 1 },
      })),
    ]);
    const digest = buildDigest([
      file("src/big.ts", [hunk("src/big.ts", 1, 1, splitDel)], { status: "deleted" }),
      file("src/self.ts", [intra]),
    ]);
    const text = formatDigest(digest, "base...head");
    assert.match(
      text,
      /- src\/big\.ts · deleted \+0\/-30 · move · moved to src\/p1\.ts, src\/p2\.ts \(\+1 more\)/,
    );
    assert.match(text, /- src\/self\.ts · modified \+12\/-12 · move$/m);
    assert.equal(digest.files[1]?.movedFrom, undefined);
    assert.equal(digest.files[1]?.movedTo, undefined);
  });

  it("drops incidental single-line peers next to a dominant moved source", () => {
    const added = [
      ...Array.from({ length: 20 }, (_, i) => ({
        ...add(`const coreLine${i} = ${i};`, i + 1),
        moved: { path: "src/a.ts", line: i + 1 },
      })),
      {
        ...add('import { somethingLong } from "./utils.ts";', 21),
        moved: { path: "src/unrelated.ts", line: 1 },
      },
      add("const edited1 = 1;", 22),
      add("const edited2 = 2;", 23),
    ];
    const digest = buildDigest([
      file("src/b.ts", [hunk("src/b.ts", 0, 1, added)], { status: "added" }),
    ]);
    const text = formatDigest(digest, "base...head");
    assert.match(
      text,
      /- src\/b\.ts · added \+23\/-0 · logic · 20\/23 added lines moved from src\/a\.ts$/m,
    );
  });

  it("handles pure moves in test files, suppresses replaces peers, drops <5-line peers on 10-line moves, and maps renamed peers", () => {
    const testDel = Array.from({ length: 6 }, (_, i) => ({
      ...del(`assert.equal(x, ${i});`, i + 1),
      moved: { path: "src/new.test.ts", line: i + 1 },
    }));
    const testAdd = Array.from({ length: 6 }, (_, i) => ({
      ...add(`assert.equal(x, ${i});`, i + 1),
      moved: { path: "src/old.test.ts", line: i + 1 },
    }));
    const repDel = Array.from({ length: 12 }, (_, i) => ({
      ...del(`const v${i} = ${i};`, i + 1),
      moved: { path: "v2/format.ts", line: i + 1 },
    }));
    const repAdd = Array.from({ length: 12 }, (_, i) => ({
      ...add(`const v${i} = ${i};`, i + 1),
      moved: { path: "v1/format.ts", line: i + 1 },
    }));
    const ninePlusOne = [
      ...Array.from({ length: 9 }, (_, i) => ({
        ...add(`const real${i} = ${i};`, i + 1),
        moved: { path: "src/source.ts", line: i + 1 },
      })),
      { ...add("const noise = 1;", 10), moved: { path: "src/noise.ts", line: 1 } },
      add("const extra = 2;", 11),
    ];
    const fromRenamed = Array.from({ length: 10 }, (_, i) => ({
      ...add(`const movedFromRenamed${i} = ${i};`, i + 1),
      moved: { path: "src/old-name.ts", line: i + 1 },
    }));
    const digest = buildDigest([
      file("src/old.test.ts", [hunk("src/old.test.ts", 1, 1, testDel)]),
      file("src/new.test.ts", [hunk("src/new.test.ts", 0, 1, testAdd)], { status: "added" }),
      file("v1/format.ts", [hunk("v1/format.ts", 1, 0, repDel)], { status: "deleted" }),
      file("v2/format.ts", [hunk("v2/format.ts", 0, 1, repAdd)], { status: "added" }),
      file("src/partial.ts", [hunk("src/partial.ts", 0, 1, ninePlusOne)], { status: "added" }),
      file("src/new-name.ts", [], {
        oldPath: "src/old-name.ts",
        status: "renamed",
        relocation: { kind: "rename" },
      }),
      file("src/consumer.ts", [hunk("src/consumer.ts", 0, 1, fromRenamed)], { status: "added" }),
    ]);
    const text = formatDigest(digest, "base...head");
    assert.match(
      text,
      /- src\/old\.test\.ts · modified \+0\/-6 · test · moved to src\/new\.test\.ts/,
    );
    assert.match(
      text,
      /- src\/new\.test\.ts · added \+6\/-0 · test · moved from src\/old\.test\.ts/,
    );
    assert.match(
      text,
      /- v1\/format\.ts · deleted \+0\/-12 · move · replaced by v2\/format\.ts, not a move$/m,
    );
    assert.match(
      text,
      /- v2\/format\.ts · added \+12\/-0 · move · replaces v1\/format\.ts, not a move$/m,
    );
    assert.match(text, /- src\/partial\.ts · added \+11\/-0 · logic$/m);
    assert.match(
      text,
      /- src\/consumer\.ts · added \+10\/-0 · move · moved from src\/new-name\.ts/,
    );
  });

  it("summarizes non-empty diff buckets and prints them in formatDigest", () => {
    const movedDel = [{ ...del("const moved = 1;", 1), moved: { path: "src/target.ts", line: 1 } }];
    const digest = buildDigest([
      file("src/core.ts", [hunk("src/core.ts", 1, 1, [add("a"), add("b"), del("c")])]),
      file("src/core.test.ts", [hunk("src/core.test.ts", 0, 1, [add("t1"), add("t2")])]),
      file("docs/readme.md", [hunk("docs/readme.md", 1, 1, [add("doc")])]),
      file("api/client.gen.ts", [hunk("api/client.gen.ts", 1, 1, [add("gen"), del("old")])]),
      file("src/moved.ts", [hunk("src/moved.ts", 1, 1, movedDel)]),
      file("src/renamed.ts", [], {
        oldPath: "src/old.ts",
        status: "renamed",
        relocation: { kind: "rename" },
      }),
      file("pnpm-lock.yaml", [], { added: 400, removed: 200 }),
    ]);

    const buckets = summarizeBuckets(digest.files);
    assert.deepEqual(buckets, [
      { bucket: "code", files: 1, added: 2, removed: 1 },
      { bucket: "tests", files: 1, added: 2, removed: 0 },
      { bucket: "docs", files: 1, added: 1, removed: 0 },
      { bucket: "mechanical", files: 4, added: 401, removed: 202 },
    ]);
    assert.equal(
      formatBucketStats(buckets),
      "Code +2/-1 · Tests +2/-0 · Docs +1/-0 · Mechanical 4 files",
    );

    const text = formatDigest(digest, "base...head");
    assert.match(
      text,
      /^buckets: Code \+2\/-1 · Tests \+2\/-0 · Docs \+1\/-0 · Mechanical 4 files$/m,
    );
    assert.match(text, /^- pnpm-lock\.yaml · modified \+400\/-200 · lockfile$/m);
  });

  it("omits zero buckets and falls back to file count when a bucket has no line deltas", () => {
    const imageOnly = buildDigest([
      file("images/shot.png", [], { binary: true, image: true, status: "added" }),
      file("src/only.test.ts", [hunk("src/only.test.ts", 0, 1, [add("t1")])]),
    ]);
    const buckets = summarizeBuckets(imageOnly.files);
    assert.deepEqual(buckets, [
      { bucket: "code", files: 1, added: 0, removed: 0 },
      { bucket: "tests", files: 1, added: 1, removed: 0 },
    ]);
    assert.equal(formatBucketStats(buckets), "Code 1 file · Tests +1/-0");
    assert.equal(formatBucketStats([]), undefined);
  });
});
