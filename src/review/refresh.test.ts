import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it } from "vite-plus/test";
import { cmdIndex, cmdRefresh, cmdShow, cmdValidate, sourceDrift } from "../cli/commands.ts";
import { parseArgv } from "../cli/args.ts";
import { parseUnifiedDiff } from "../git/diff.ts";
import { apiFsRel } from "../api/paths.ts";
import { exportStaticSite } from "../api/snapshot.ts";
import type { ApiReview } from "../api/types.ts";
import { git } from "../git/exec.ts";
import { parseReviewJson } from "../schema/review.ts";
import { shortSha, type DiffFile, type LiveHunk, type ReviewDocument } from "../schema/types.ts";
import {
  MIXED_GROUP_APP,
  MIXED_GROUP_DOCS,
  mixedCoveringDocument,
  reviewFileBody,
  writeCoveringDocument,
} from "../test/covering-document.ts";
import { createExampleRepo } from "../test/example-repo.ts";
import { coverReview } from "./coverage.ts";
import { formatRefresh, matchHunks, refreshDocument } from "./refresh.ts";
import { tempRoots } from "../test/temp-roots.ts";

const roots = tempRoots();

function hunk(path: string, oldStart: number, newStart: number, changed: string[]): LiveHunk {
  return {
    path,
    oldStart,
    oldLines: 1,
    newStart,
    newLines: 1,
    header: `@@ -${oldStart} +${newStart} @@`,
    lines: [
      { kind: "ctx", oldNumber: oldStart, newNumber: newStart, text: "context" },
      ...changed.map((text) => ({
        kind: "add" as const,
        oldNumber: null,
        newNumber: newStart,
        text,
      })),
    ],
    patch: "",
  };
}

function file(path: string, hunks: LiveHunk[], extra: Partial<DiffFile> = {}): DiffFile {
  return {
    path,
    status: "modified",
    binary: false,
    image: false,
    headerPatch: `diff --git a/${path} b/${path}\n`,
    patch: "",
    hunks,
    ...extra,
  };
}

function document(groups: ReviewDocument["groups"]): ReviewDocument {
  return {
    version: 1,
    source: { baseRef: "main", headRef: "feat", baseSha: "a".repeat(40), headSha: "b".repeat(40) },
    size: "small",
    title: "T",
    summary: "S",
    groups,
  };
}

describe("matchHunks", () => {
  it("keeps a hunk whose changed lines are the same even when its start moved", () => {
    const previous = [file("a.ts", [hunk("a.ts", 10, 10, ["x"]), hunk("a.ts", 40, 40, ["y"])])];
    const next = [file("a.ts", [hunk("a.ts", 10, 12, ["x"]), hunk("a.ts", 40, 42, ["z"])])];
    const delta = matchHunks(previous, next);
    assert.equal(delta.same.length, 1);
    assert.equal(delta.same[0]?.previous.newStart, 10);
    assert.equal(delta.same[0]?.next.newStart, 12);
    assert.equal(delta.changed.length, 1, "overlapping old lines with other content is an edit");
    assert.equal(delta.changed[0]?.previous.newStart, 40);
    assert.equal(delta.changed[0]?.next.newStart, 42);
    assert.deepEqual(delta.added, []);
    assert.deepEqual(delta.removed, []);
  });

  it("marks an edit that only moves whitespace as a reformat", () => {
    const previous = [file("a.ts", [hunk("a.ts", 10, 10, ["foo(a, b);"])])];
    const next = [file("a.ts", [hunk("a.ts", 10, 10, ["foo(", "  a,", "  b", ");"])])];
    const delta = matchHunks(previous, next);
    assert.equal(delta.reformat.length, 1);
    assert.equal(delta.changed.length, 0);
    const before = document([
      {
        id: "a",
        title: "A",
        why: "w",
        summary: "s",
        suggestedOrder: 0,
        hunkRefs: [{ path: "a.ts" }],
      },
    ]);
    const result = refreshDocument(before, previous, next, before.source);
    assert.deepEqual(
      result.groups.map((group) => [group.id, group.changed.length, group.reformatted.length]),
      [["a", 0, 1]],
    );
    const text = formatRefresh(result, next, {
      commits: [],
      stalePins: [],
      editedSinceHead: new Set(),
    });
    assert.match(
      text,
      /^- a\.ts · modified \+4\/-0 · logic · hunks: a\.ts@10\+10 reformat · in a$/m,
    );
    assert.match(text, /^- a: 1 hunk reformatted$/m);
  });

  it("treats a hunk in another region of the file as new, and the old one as gone", () => {
    const previous = [file("a.ts", [hunk("a.ts", 10, 10, ["x"])])];
    const next = [file("a.ts", [hunk("a.ts", 80, 80, ["z"])])];
    const delta = matchHunks(previous, next);
    assert.equal(delta.changed.length, 0);
    assert.equal(delta.added.length, 1);
    assert.equal(delta.removed.length, 1);
  });

  it("tells image hunks apart by their header", () => {
    const image = (header: string): DiffFile =>
      file("shot.png", [hunk("shot.png", 0, 0, [])], { image: true, headerPatch: header });
    const changed = matchHunks([image("index 111..222")], [image("index 111..333")]);
    assert.equal(changed.same.length, 0);
    const same = matchHunks([image("index 111..222")], [image("index 111..222")]);
    assert.equal(same.same.length, 1);
  });
});

describe("refreshDocument", () => {
  it("counts an edited hunk once, in the group whose ref is the most specific", () => {
    const files = (text: string) => [
      file("shots/a.ts", [hunk("shots/a.ts", 1, 1, [text])]),
      file("shots/b.ts", [hunk("shots/b.ts", 1, 1, ["same"])]),
    ];
    const group = { title: "T", why: "w", summary: "s" };
    const before = document([
      { ...group, id: "mechanical", suggestedOrder: 0, hunkRefs: [{ dir: "shots/" }] },
      {
        ...group,
        id: "story",
        suggestedOrder: 1,
        hunkRefs: [{ path: "shots/a.ts" }, { path: "shots/a.ts", oldStart: 1, newStart: 1 }],
      },
    ]);
    const result = refreshDocument(before, files("old"), files("new"), before.source);
    assert.deepEqual(
      result.groups.map((change) => [change.id, change.changed.length]),
      [["story", 1]],
    );
    assert.deepEqual(result.unchanged, ["mechanical"]);
  });

  it("drafts a new hunk under a directory ref into update", () => {
    const previous = [file("shots/a.png", [hunk("shots/a.png", 1, 1, ["a"])])];
    const next = [
      file("shots/a.png", [hunk("shots/a.png", 1, 1, ["a"])]),
      file("shots/logic.ts", [hunk("shots/logic.ts", 1, 1, ["code"])], { status: "added" }),
    ];
    const before = document([
      {
        id: "mechanical",
        title: "M",
        why: "w",
        summary: "s",
        suggestedOrder: 0,
        hunkRefs: [{ dir: "shots/" }],
      },
    ]);
    const result = refreshDocument(before, previous, next, before.source);
    assert.deepEqual(
      result.update?.hunks.map((item) => item.path),
      ["shots/logic.ts"],
    );
    assert.deepEqual(
      result.document.groups.map((group) => [group.id, group.hunkRefs]),
      [
        ["mechanical", [{ dir: "shots/" }]],
        ["update", [{ path: "shots/logic.ts" }]],
      ],
    );
    assert.deepEqual(result.groups, []);
  });

  it("re-points located refs, keeps path refs, drops gone refs, and drafts an update group", () => {
    const previous = [
      file("a.ts", [hunk("a.ts", 10, 10, ["x"]), hunk("a.ts", 40, 40, ["y"])]),
      file("b.ts", [hunk("b.ts", 1, 1, ["b"])]),
      file("gone.ts", [hunk("gone.ts", 1, 1, ["g"])]),
    ];
    const next = [
      file("a.ts", [hunk("a.ts", 10, 12, ["x"]), hunk("a.ts", 90, 92, ["z"])]),
      file("b.ts", [hunk("b.ts", 1, 1, ["b", "edited"]), hunk("b.ts", 30, 30, ["more"])]),
      file("fresh.ts", [hunk("fresh.ts", 1, 1, ["f"])], { status: "added" }),
    ];
    const before = document([
      {
        id: "update",
        title: "A",
        why: "w",
        summary: "s",
        suggestedOrder: 0,
        hunkRefs: [
          { path: "a.ts", oldStart: 10, newStart: 10 },
          { path: "a.ts", oldStart: 40, newStart: 40 },
        ],
      },
      {
        id: "b",
        title: "B",
        why: "w",
        summary: "s",
        legacyLookFor: ["Breaking. b throws."],
        questions: ["Why does b throw?"],
        suggestedOrder: 1,
        hunkRefs: [{ path: "b.ts" }],
      },
      {
        id: "g",
        title: "G",
        why: "w",
        summary: "s",
        questions: ["Why is g gone?", "Why now?"],
        suggestedOrder: 2,
        hunkRefs: [{ path: "gone.ts" }],
      },
    ]);
    const source = { ...before.source, headSha: "c".repeat(40) };
    const result = refreshDocument(before, previous, next, source);

    assert.deepEqual(result.document.source, source);
    assert.deepEqual(result.document.groups[0]?.hunkRefs, [
      { path: "a.ts", oldStart: 10, newStart: 12 },
    ]);
    assert.deepEqual(result.document.groups[1]?.hunkRefs, [{ path: "b.ts" }]);
    assert.deepEqual(result.document.groups[2]?.hunkRefs, []);
    assert.deepEqual(
      result.groups.map((group) => [
        group.id,
        group.dropped.length,
        group.moved,
        group.changed.length,
        group.reformatted.length,
        group.newHunks.length,
        group.empty,
      ]),
      [
        ["update", 1, 1, 0, 0, 0, false],
        ["b", 0, 0, 1, 0, 1, false],
        ["g", 1, 0, 0, 0, 0, true],
      ],
    );
    assert.deepEqual(result.unchanged, []);
    const update = result.document.groups[3];
    assert.equal(update?.id, "update-2");
    assert.equal(update?.suggestedOrder, 3);
    assert.match(update?.why ?? "", /new since bbbbbbb/);
    assert.deepEqual(update?.hunkRefs, [
      { path: "a.ts", oldStart: 90, newStart: 92 },
      { path: "fresh.ts" },
    ]);
    assert.equal(before.groups.length, 3, "input document is not mutated");

    const text = formatRefresh(result, next, {
      commits: ["Add fresh"],
      stalePins: ["s9"],
      editedSinceHead: new Set(),
    });
    assert.match(text, /^# Refresh main\.\.\.feat — head bbbbbbb -> ccccccc · base unchanged$/m);
    assert.match(text, /^# 2 files changed · 1 new · 1 gone · 0 same$/m);
    assert.match(text, /^Commits since bbbbbbb:\n- Add fresh$/m);
    assert.match(
      text,
      /^- a\.ts · modified \+2\/-0 · logic · hunks: a\.ts@10\+12 same, a\.ts@90\+92 new · gone: a\.ts@40\+40 · in update, update-2$/m,
    );
    assert.match(
      text,
      /^- b\.ts · modified \+3\/-0 · logic · hunks: b\.ts@1\+1 changed, b\.ts@30\+30 new · in b$/m,
    );
    assert.match(text, /^- fresh\.ts · added \+1\/-0 · logic · new · in update-2$/m);
    assert.match(text, /^- gone\.ts · gone · was in g$/m);
    assert.match(text, /^- update: 1 ref gone · 1 ref re-pointed$/m);
    assert.match(text, /^- b: 1 hunk changed · 1 new hunk · 1 question to re-check$/m);
    assert.match(text, /^- g: 1 ref gone · now empty$/m);
    assert.match(text, /^- update-2: draft · 2 uncovered hunks$/m);
    assert.match(text, /^Pins off a live line: s9$/m);
    assert.match(text, /^lookFor to convert to attention: b$/m);
  });

  it("inlines only new and changed numbered patches when within budget, excluding same, reformat, lockfiles, binaries, and images", () => {
    const previous = parseUnifiedDiff(
      [
        "diff --git a/src/code.ts b/src/code.ts",
        "--- a/src/code.ts",
        "+++ b/src/code.ts",
        "@@ -1,3 +1,4 @@",
        " const a = 1;",
        "+const kept = 1;",
        " const b = 2;",
        " const c = 3;",
        "@@ -20,3 +21,4 @@",
        " function run() {",
        "+  return oldValue();",
        " }",
        " // end",
        "@@ -40,2 +42,3 @@",
        " // fmt",
        "+call(x, y);",
        " // tail",
        "",
      ].join("\n"),
    );
    const next = [
      ...parseUnifiedDiff(
        [
          "diff --git a/src/code.ts b/src/code.ts",
          "--- a/src/code.ts",
          "+++ b/src/code.ts",
          "@@ -1,3 +1,4 @@",
          " const a = 1;",
          "+const kept = 1;",
          " const b = 2;",
          " const c = 3;",
          "@@ -20,3 +21,4 @@",
          " function run() {",
          "+  return newValue();",
          " }",
          " // end",
          "@@ -40,2 +42,5 @@",
          " // fmt",
          "+call(",
          "+  x, y",
          "+);",
          " // tail",
          "@@ -60,2 +65,3 @@",
          " // extra",
          "+export const added = true;",
          " // done",
          "diff --git a/src/fresh.ts b/src/fresh.ts",
          "new file mode 100644",
          "--- /dev/null",
          "+++ b/src/fresh.ts",
          "@@ -0,0 +1,2 @@",
          "+export const one = 1;",
          "+export const two = 2;",
          "diff --git a/package-lock.json b/package-lock.json",
          "--- a/package-lock.json",
          "+++ b/package-lock.json",
          "@@ -1 +1 @@",
          '-"version": "1.0.0"',
          '+"version": "2.0.0"',
          "diff --git a/assets/blob.bin b/assets/blob.bin",
          "Binary files a/assets/blob.bin and b/assets/blob.bin differ",
          "",
        ].join("\n"),
      ),
      file("shots/new.png", [hunk("shots/new.png", 0, 0, [])], {
        status: "added",
        image: true,
        headerPatch: "diff --git a/shots/new.png b/shots/new.png\nnew file mode 100644\n",
      }),
    ];
    const before = document([
      {
        id: "code",
        title: "Code",
        why: "w",
        summary: "s",
        suggestedOrder: 0,
        hunkRefs: [{ path: "src/code.ts" }],
      },
    ]);
    const source = { ...before.source, headSha: "c".repeat(40) };
    const result = refreshDocument(before, previous, next, source);
    const text = formatRefresh(result, next, {
      commits: ["Update run"],
      stalePins: [],
      editedSinceHead: new Set(),
    });

    assert.match(text, /^read: inline · 3 hunks in 2 files · 4 changed lines$/m);
    assert.match(text, /^# Delta · 3 hunks in 2 files · 4 changed lines$/m);
    assert.match(text, /22 \+ {2}return newValue\(\);/, "changed hunk is numbered and inlined");
    assert.match(text, /66 \+export const added = true;/, "new hunk in edited file is inlined");
    assert.match(text, /^1 \+export const one = 1;$/m, "new added file uses single-column numbers");
    assert.match(text, /^2 \+export const two = 2;$/m);
    assert.doesNotMatch(text, /\+const kept = 1;/, "same hunk is excluded from delta");
    assert.doesNotMatch(text, /\+call\(/, "reformat hunk is excluded from delta");
    const inlined = text.slice(text.indexOf("# Delta"));
    assert.doesNotMatch(inlined, /package-lock\.json/, "lockfile is excluded from delta");
    assert.doesNotMatch(inlined, /blob\.bin/, "binary is excluded from delta");
    assert.doesNotMatch(text, /diff --git a\/shots\/new\.png/, "image is excluded from delta");
    assert.match(text, /# End of delta$/);
  });

  it("emits read: show targets without silent truncation when delta exceeds budget", () => {
    const previous = parseUnifiedDiff(
      [
        "diff --git a/src/code.ts b/src/code.ts",
        "--- a/src/code.ts",
        "+++ b/src/code.ts",
        "@@ -1,2 +1,3 @@",
        " // top",
        "+const keep = 1;",
        " // mid",
        "@@ -20,2 +21,3 @@",
        " // low",
        "+const oldVal = 1;",
        " // end",
        "",
      ].join("\n"),
    );
    const next = parseUnifiedDiff(
      [
        "diff --git a/src/code.ts b/src/code.ts",
        "--- a/src/code.ts",
        "+++ b/src/code.ts",
        "@@ -1,2 +1,3 @@",
        " // top",
        "+const keep = 1;",
        " // mid",
        "@@ -20,2 +21,3 @@",
        " // low",
        `+const newVal = "${"x".repeat(400)}";`,
        " // end",
        "diff --git a/src/added.ts b/src/added.ts",
        "new file mode 100644",
        "--- /dev/null",
        "+++ b/src/added.ts",
        "@@ -0,0 +1,2 @@",
        `+export const big = "${"y".repeat(400)}";`,
        "+export const more = 2;",
        "diff --git a/src/old.ts b/src/moved.ts",
        "similarity index 80%",
        "rename from src/old.ts",
        "rename to src/moved.ts",
        "--- a/src/old.ts",
        "+++ b/src/moved.ts",
        "@@ -1,2 +1,2 @@",
        " const same = true;",
        "-export const v = 1;",
        "+export const v = 2;",
        "",
      ].join("\n"),
    );
    const before = document([
      {
        id: "code",
        title: "Code",
        why: "w",
        summary: "s",
        suggestedOrder: 0,
        hunkRefs: [{ path: "src/code.ts" }],
      },
    ]);
    const source = { ...before.source, headSha: "c".repeat(40) };
    const result = refreshDocument(before, previous, next, source);
    const text = formatRefresh(
      result,
      next,
      { commits: [], stalePins: [], editedSinceHead: new Set() },
      600,
    );

    assert.doesNotMatch(text, /^read: inline/m);
    assert.doesNotMatch(text, /^# Delta/m);
    assert.doesNotMatch(text, /^diff --git /m);
    assert.doesNotMatch(text, /# End of delta/);
    const expectedRead = `read: show --base ${"a".repeat(40)} --head ${"c".repeat(40)} --hunk 'src/code.ts@20+21' --file 'src/added.ts' --hunk 'src/old.ts -> src/moved.ts@1+1'`;
    assert.ok(text.includes(expectedRead), `expected read line:\n${expectedRead}\nin:\n${text}`);
    assert.ok(
      text.indexOf("Groups:") < text.indexOf(expectedRead),
      "read: show sits below Files and Groups so long target lists never push summaries down",
    );
  });

  it("single-quotes shell metacharacters in read: show and omits generated files from inline deltas", () => {
    const previous = parseUnifiedDiff("");
    const next = parseUnifiedDiff(
      [
        "diff --git a/src/$price`1`.ts b/src/$price`1`.ts",
        "new file mode 100644",
        "--- /dev/null",
        "+++ b/src/$price`1`.ts",
        "@@ -0,0 +1,1 @@",
        `+export const p = "${"x".repeat(400)}";`,
        "diff --git a/src/gen.ts b/src/gen.ts",
        "new file mode 100644",
        "--- /dev/null",
        "+++ b/src/gen.ts",
        "@@ -0,0 +1,1 @@",
        "+export const generated = true;",
        "",
      ].join("\n"),
    );
    const genFile = next.find((file) => file.path === "src/gen.ts");
    assert.ok(genFile);
    genFile.generated = true;

    const before = document([]);
    const source = { ...before.source, headSha: "c".repeat(40) };
    const result = refreshDocument(before, previous, next, source);
    const overBudget = formatRefresh(
      result,
      next,
      { commits: [], stalePins: [], editedSinceHead: new Set() },
      100,
    );
    assert.ok(
      overBudget.includes("--file 'src/$price`1`.ts'"),
      `expected single-quoted path in:\n${overBudget}`,
    );
    assert.doesNotMatch(overBudget, /--file 'src\/gen\.ts'/);

    const inline = formatRefresh(
      result,
      next,
      { commits: [], stalePins: [], editedSinceHead: new Set() },
      27_000,
    );
    assert.match(inline, /^read: inline · 1 hunk in 1 file/m);
    assert.doesNotMatch(inline, /diff --git a\/src\/gen\.ts/);
  });

  it("emits no read line or delta block when only same, reformat, or gone hunks exist", () => {
    const previous = parseUnifiedDiff(
      [
        "diff --git a/src/a.ts b/src/a.ts",
        "--- a/src/a.ts",
        "+++ b/src/a.ts",
        "@@ -1,2 +1,3 @@",
        " // top",
        "+foo(a, b);",
        " // end",
        "diff --git a/src/gone.ts b/src/gone.ts",
        "--- a/src/gone.ts",
        "+++ b/src/gone.ts",
        "@@ -1,2 +1,3 @@",
        " // gone",
        "+const gone = 1;",
        " // end",
        "",
      ].join("\n"),
    );
    const next = parseUnifiedDiff(
      [
        "diff --git a/src/a.ts b/src/a.ts",
        "--- a/src/a.ts",
        "+++ b/src/a.ts",
        "@@ -1,2 +1,5 @@",
        " // top",
        "+foo(",
        "+  a, b",
        "+);",
        " // end",
        "",
      ].join("\n"),
    );
    const before = document([
      {
        id: "a",
        title: "A",
        why: "w",
        summary: "s",
        suggestedOrder: 0,
        hunkRefs: [{ path: "src/a.ts" }],
      },
      {
        id: "gone",
        title: "Gone",
        why: "w",
        summary: "s",
        suggestedOrder: 1,
        hunkRefs: [{ path: "src/gone.ts" }],
      },
    ]);
    const source = { ...before.source, headSha: "c".repeat(40) };
    const result = refreshDocument(before, previous, next, source);
    const text = formatRefresh(result, next, {
      commits: ["Format and drop gone"],
      stalePins: [],
      editedSinceHead: new Set(),
    });

    assert.doesNotMatch(text, /^read:/m);
    assert.doesNotMatch(text, /^# Delta/m);
    assert.doesNotMatch(text, /^diff --git /m);
    assert.doesNotMatch(text, /# End of delta/);
    assert.match(text, /^- a: 1 hunk reformatted$/m);
    assert.match(text, /^- gone: 1 ref gone · now empty$/m);
  });
});

describe("cmdRefresh", () => {
  it("names a changed lockfile and a changed binary, which have no hunks", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-refresh-hunkless-"));
    roots.push(root);
    const repo = await createExampleRepo(join(root, "repo"));
    const commit = async (lock: string, bytes: number[]) => {
      await writeFile(join(repo.root, "pnpm-lock.yaml"), lock);
      await writeFile(join(repo.root, "font.woff2"), Buffer.from(bytes));
      await git(repo.root, ["add", "-A"]);
      await git(repo.root, ["commit", "-m", "Update dependencies"]);
    };
    await commit("a@1.0.0\n", [0, 1]);
    const dataPath = join(root, "review.json");
    const index = await cmdIndex(repo.root, repo.base, "main");
    await writeFile(dataPath, reviewFileBody(mixedCoveringDocument(index)));

    await commit("a@1.0.1\n", [0, 2]);
    const { report } = await cmdRefresh(repo.root, dataPath, undefined, undefined);
    assert.match(report, /^# 2 files changed · 0 new · 0 gone · \d+ same$/m);
    assert.match(report, /^- pnpm-lock\.yaml · lockfile changed$/m);
    assert.match(report, /^- font\.woff2 · binary changed$/m);
  });

  it("lists a file once when a lockfile or binary is new, gone, or replaces text", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-refresh-binary-"));
    roots.push(root);
    const repo = await createExampleRepo(join(root, "repo"));
    const commit = async () => {
      await git(repo.root, ["add", "-A"]);
      await git(repo.root, ["commit", "-m", "Update assets"]);
    };
    await writeFile(join(repo.root, "data.dat"), "text\n");
    await writeFile(join(repo.root, "old.woff2"), Buffer.from([0, 1]));
    await commit();
    const dataPath = join(root, "review.json");
    const index = await cmdIndex(repo.root, repo.base, "main");
    await writeCoveringDocument(dataPath, index);

    await writeFile(join(repo.root, "data.dat"), Buffer.from([0, 3]));
    await writeFile(join(repo.root, "new.woff2"), Buffer.from([0, 2]));
    await writeFile(join(repo.root, "pnpm-lock.yaml"), "a@1.0.0\n");
    await rm(join(repo.root, "old.woff2"));
    await commit();
    const { report } = await cmdRefresh(repo.root, dataPath, undefined, undefined);
    assert.match(report, /^# 1 file changed · 2 new · 1 gone · \d+ same$/m);
    assert.deepEqual(report.match(/^- (?:data\.dat|new\.woff2|old\.woff2|pnpm-lock\.yaml) .*$/gm), [
      "- new.woff2 · binary new",
      "- pnpm-lock.yaml · lockfile new",
      "- data.dat · binary changed",
      "- old.woff2 · gone",
    ]);
  });

  it("carries a review over a new commit, exports the draft, and validate rejects the update stub until filled", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-refresh-"));
    roots.push(root);
    const repo = await createExampleRepo(join(root, "repo"));
    const index = await cmdIndex(repo.root, repo.base, "main");
    const before = mixedCoveringDocument(index);
    const dataPath = join(root, "review.json");
    await writeFile(dataPath, reviewFileBody(before));

    const idle = await cmdRefresh(repo.root, dataPath, undefined, undefined);
    assert.equal(idle.changed, false);
    assert.match(idle.report, /^nothing to refresh/);

    const app = await readFile(join(repo.root, "src/app.ts"), "utf8");
    await writeFile(
      join(repo.root, "src/app.ts"),
      app.replace(
        'export const name = "beta";\n',
        'export const name = "beta";\nexport const version = 3;\n',
      ),
    );
    await writeFile(join(repo.root, "README.md"), "# Example\n\nBase readme.\n", "utf8");
    await writeFile(join(repo.root, "src/extra.ts"), "export const extra = true;\n", "utf8");
    await git(repo.root, ["add", "-A"]);
    await git(repo.root, ["commit", "-m", "Add version, extra, revert README"]);
    const head2 = (await git(repo.root, ["rev-parse", "HEAD"])).trim();

    const { document, report, changed } = await cmdRefresh(
      repo.root,
      dataPath,
      undefined,
      undefined,
    );
    assert.equal(changed, true);
    assert.equal(document.source.headSha, head2);
    assert.equal(document.source.baseSha, repo.base);

    const appGroup = document.groups.find((group) => group.id === MIXED_GROUP_APP);
    assert.deepEqual(appGroup?.hunkRefs, [
      { path: "src/app.ts", oldStart: 1, newStart: 1 },
      { path: "src/app.ts", oldStart: 97, newStart: 98 },
    ]);
    assert.deepEqual(document.groups.find((group) => group.id === MIXED_GROUP_DOCS)?.hunkRefs, []);
    const update = document.groups.at(-1);
    assert.equal(update?.id, "update");
    assert.deepEqual(update?.hunkRefs, [{ path: "src/extra.ts" }]);
    assert.equal(appGroup?.attention?.kind, "contract", "prose is untouched");
    assert.equal(appGroup?.questions?.length, 2, "questions are untouched");
    assert.equal(appGroup?.focus, undefined, "the focus sat on the changed hunk");
    assert.deepEqual(
      appGroup?.notes?.map((note) => note.line),
      [101],
      "the note on the same hunk follows it down one line",
    );

    assert.match(report, /^Commits since [0-9a-f]{7}:\n- Add version, extra, revert README$/m);
    assert.match(
      report,
      /^- src\/app\.ts · modified .* · hunks: src\/app\.ts@1\+1 changed, src\/app\.ts@97\+98 same · in app$/m,
    );
    assert.match(report, /^- src\/extra\.ts · added \+1\/-0 · logic · new · in update$/m);
    assert.match(report, /^- README\.md · gone · was in docs$/m);
    assert.match(
      report,
      /^- app: 1 hunk changed · 1 focus range dropped · 2 notes dropped · 1 ref re-pointed · 2 questions to re-check$/m,
    );
    assert.match(report, /^- docs: 1 ref gone · now empty$/m);
    assert.match(report, /^- update: draft · 1 uncovered hunk$/m);
    assert.match(
      report,
      /^- same: app-test, helpers, types, relocations, move-block, legacy, guide, images$/m,
    );
    assert.match(report, /^read: inline · 2 hunks in 2 files · \d+ changed lines$/m);
    assert.match(report, /^# Delta · 2 hunks in 2 files · \d+ changed lines$/m);
    assert.match(report, /^diff --git a\/src\/app\.ts b\/src\/app\.ts$/m);
    assert.match(report, /\+export const version = 3;/);
    assert.match(report, /^diff --git a\/src\/extra\.ts b\/src\/extra\.ts$/m);
    assert.match(report, /^1 \+export const extra = true;$/m);
    assert.doesNotMatch(report, /beta-end/, "same hunk in src/app.ts stays out of inline delta");
    assert.doesNotMatch(report, /diff --git a\/src\/types\.ts/, "unchanged files stay out");
    assert.match(report, /# End of delta$/);

    const written = parseReviewJson(await readFile(dataPath, "utf8"));
    assert.equal(written.ok, true, written.ok ? "" : written.errors.join("\n"));
    const { coverage } = await coverReview(repo.root, document);
    assert.equal(coverage.unassigned.length, 0);
    assert.equal(coverage.stale.length, 0);
    await assert.rejects(
      () => cmdValidate(repo.root, dataPath),
      /draft:.*group "update" summary still has draft placeholder/s,
    );

    const filledPath = join(root, "review-filled.json");
    const filled = {
      ...document,
      groups: document.groups.map(({ why, ...group }) =>
        group.id === "update"
          ? { ...group, summary: "Adds `src/extra.ts` flag export." }
          : { ...group, ...(why === undefined ? {} : { why }) },
      ),
    };
    await writeFile(filledPath, reviewFileBody(filled));
    const validated = await cmdValidate(repo.root, filledPath);
    assert.equal(validated.document.groups.length, document.groups.length);

    const kept = `review.${shortSha(before.source.headSha ?? "")}.json`;
    assert.equal(document.previous, kept);
    assert.equal(await readFile(join(root, kept), "utf8"), reviewFileBody(before));

    const uiRoot = join(root, "ui");
    await mkdir(uiRoot);
    await writeFile(join(uiRoot, "index.html"), "<!doctype html>\n");
    const site = join(root, "site");
    await exportStaticSite({ cwd: repo.root, dataPath, outDir: site, uiRoot });
    const hosted = JSON.parse(
      await readFile(join(site, ...apiFsRel({ kind: "review" }).split("/")), "utf8"),
    ) as ApiReview;

    // The skill's hosted Refresh path: `jq .document` saves the review.json back.
    const saved = `${JSON.stringify(hosted.document, null, 2)}\n`;
    assert.deepEqual(JSON.parse(saved), JSON.parse(await readFile(dataPath, "utf8")));
    const copied = join(root, "hosted", "review.json");
    await mkdir(dirname(copied));
    await writeFile(copied, saved);
    const again = await cmdRefresh(repo.root, copied, undefined, undefined);
    assert.equal(again.changed, false, "the kept review is not copied, and that is fine");

    const changes = hosted.changes;
    assert.deepEqual(changes?.since, { baseSha: repo.base, headSha: before.source.headSha });
    assert.deepEqual(changes?.hunks, { new: 1, changed: 1, reformat: 0, gone: 1 });
    const groups = new Map(changes?.groups.map((group) => [group.id, group]));
    assert.deepEqual(groups.get(MIXED_GROUP_APP)?.hunks, {
      new: 0,
      changed: 1,
      reformat: 0,
      gone: 0,
    });
    assert.deepEqual(groups.get(MIXED_GROUP_DOCS)?.files, { added: [], removed: ["README.md"] });
    assert.equal(groups.get("update")?.state, "added");
    assert.equal(groups.has("helpers"), false, "unchanged groups stay out");
  });

  it("refuses a document without pinned commits", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-refresh-old-"));
    roots.push(root);
    const repo = await createExampleRepo(join(root, "repo"));
    const index = await cmdIndex(repo.root, repo.base, repo.head);
    const { baseSha: _b, headSha: _h, ...unpinned } = index.source;
    const dataPath = join(root, "review.json");
    await writeFile(
      dataPath,
      reviewFileBody({ ...mixedCoveringDocument(index), source: unpinned }),
    );
    await assert.rejects(
      () => cmdRefresh(repo.root, dataPath, undefined, undefined),
      /source\.baseSha and source\.headSha/,
    );
  });

  it("prints executable read: show targets when cmdRefresh exceeds budget", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-refresh-budget-"));
    roots.push(root);
    const repo = await createExampleRepo(join(root, "repo"));
    const index = await cmdIndex(repo.root, repo.base, "main");
    const before = mixedCoveringDocument(index);
    const dataPath = join(root, "review.json");
    await writeFile(dataPath, reviewFileBody(before));

    const app = await readFile(join(repo.root, "src/app.ts"), "utf8");
    await writeFile(
      join(repo.root, "src/app.ts"),
      app.replace(
        'export const name = "beta";\n',
        'export const name = "beta";\nexport const version = 3;\n',
      ),
    );
    await writeFile(join(repo.root, "src/extra.ts"), "export const extra = true;\n", "utf8");
    await git(repo.root, ["add", "-A"]);
    await git(repo.root, ["commit", "-m", "Add version and extra"]);

    const { report } = await cmdRefresh(repo.root, dataPath, undefined, undefined, { budget: 200 });
    assert.doesNotMatch(report, /^read: inline/m);
    assert.doesNotMatch(report, /^# Delta/m);
    assert.doesNotMatch(report, /^diff --git /m);
    const readLine = report.split("\n").find((line) => line.startsWith("read: show "));
    assert.ok(readLine, `expected read: show line in:\n${report}`);
    const tokens = [...readLine.slice("read: ".length).matchAll(/'([^']*)'|(\S+)/g)].map(
      (match) => match[1] ?? match[2] ?? "",
    );
    const parsed = parseArgv(tokens, repo.root);
    assert.equal(parsed.kind, "command");
    assert.equal(parsed.command, "show");
    const fetched = await cmdShow(repo.root, parsed.base, parsed.head, parsed.show);
    assert.match(fetched, /\+export const version = 3;/);
    assert.match(fetched, /^1 \+export const extra = true;$/m);
    assert.doesNotMatch(fetched, /beta-end/);
  });

  it("accounts for the written review.json size in the default inline budget", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-refresh-doc-budget-"));
    roots.push(root);
    const repo = await createExampleRepo(join(root, "repo"));
    const index = await cmdIndex(repo.root, repo.base, "main");
    const before = {
      ...mixedCoveringDocument(index),
      summary: "Long review prose. ".repeat(1400).trim(),
    };
    const dataPath = join(root, "review.json");
    await writeFile(dataPath, reviewFileBody(before));

    await writeFile(join(repo.root, "src/extra.ts"), "export const extra = true;\n", "utf8");
    await git(repo.root, ["add", "-A"]);
    await git(repo.root, ["commit", "-m", "Add extra"]);

    const { report } = await cmdRefresh(repo.root, dataPath, undefined, undefined);
    assert.doesNotMatch(report, /^read: inline/m);
    assert.match(report, /^read: show /m);
  });
});

describe("sourceDrift", () => {
  it("names the commit that moved", () => {
    const source = {
      baseRef: "main",
      headRef: "feat",
      baseSha: "a".repeat(40),
      headSha: "b".repeat(40),
    };
    assert.equal(
      sourceDrift(source, { baseSha: source.baseSha, headSha: source.headSha }, "r.json"),
      undefined,
    );
    assert.equal(
      sourceDrift(source, { baseSha: source.baseSha, headSha: "c".repeat(40) }, "r.json"),
      "head bbbbbbb -> ccccccc since this review was written. Run: comprehende refresh --data r.json",
    );
    assert.equal(
      sourceDrift({ baseRef: "main", headRef: "feat" }, { baseSha: "x", headSha: "y" }, "r.json"),
      undefined,
    );
  });
});
