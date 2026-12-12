import assert from "node:assert/strict";
import { describe, it } from "vite-plus/test";
import { buildDigest, formatDigest, isMechanicalFile, type DigestFile } from "./digest.ts";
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

  it("prefers rename over test and skips binaries", () => {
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
});
