import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, it } from "vite-plus/test";
import { git } from "./exec.ts";
import { readDiff } from "./diff.ts";
import { markMovedLines } from "./moved.ts";
import { initEmptyRepo } from "../test/init-repo.ts";
import type { DiffFile } from "../schema/types.ts";

const roots: string[] = [];

afterAll(() => {
  for (const root of roots) {
    rmSync(root, { recursive: true, force: true });
  }
});

const BLOCK = [
  "export function movedBlock(): number {",
  "  const value = 42;",
  '  const label = "relocated-body-text";',
  "  return value + label.length;",
  "}",
].join("\n");

describe("markMovedLines", () => {
  it("marks the same blocks git --color-moved marks, and keeps rename and copy", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-moved-"));
    roots.push(root);
    await initEmptyRepo(root);
    await mkdir(join(root, "src"), { recursive: true });
    await writeFile(
      join(root, "src/alpha.ts"),
      `export const stay = 1;\n${BLOCK}\nexport const tail = 1;\n`,
      "utf8",
    );
    await writeFile(join(root, "src/beta.ts"), "export const other = 1;\n", "utf8");
    await writeFile(
      join(root, "src/keep.ts"),
      "export const kept = 1;\nexport const still = 2;\n",
      "utf8",
    );
    await writeFile(
      join(root, "src/util.ts"),
      'export const label = "util";\nexport function help(): number {\n  return 1;\n}\n',
      "utf8",
    );
    await git(root, ["add", "."]);
    await git(root, ["commit", "-m", "base"]);

    await mkdir(join(root, "lib"), { recursive: true });
    await git(root, ["mv", "src/keep.ts", "lib/keep.ts"]);
    await writeFile(
      join(root, "src/alpha.ts"),
      "export const stay = 1;\nexport const tail = 1;\n",
      "utf8",
    );
    await writeFile(
      join(root, "src/beta.ts"),
      `export const other = 1;\n${BLOCK}\nexport const added = true;\n`,
      "utf8",
    );
    await git(root, ["mv", "src/util.ts", "src/helpers.ts"]);
    await writeFile(
      join(root, "src/helpers.ts"),
      'export const label = "helpers";\nexport function help(): number {\n  return 1;\n}\n',
      "utf8",
    );
    await writeFile(join(root, "src/beta.copy.ts"), "export const other = 1;\n", "utf8");
    await git(root, ["add", "-A"]);
    await git(root, ["commit", "-m", "head"]);

    const base = (await git(root, ["rev-parse", "HEAD~1"])).trim();
    const head = (await git(root, ["rev-parse", "HEAD"])).trim();
    const files = await readDiff(root, base, head);

    const keep = files.find((file) => file.path === "lib/keep.ts");
    assert.ok(keep);
    assert.deepEqual(keep.relocation, { kind: "rename", similarity: 100 });
    assert.equal(keep.oldPath, "src/keep.ts");
    assert.equal(keep.hunks[0]?.header, "relocation");
    assert.equal(keep.hunks[0]?.lines.length, 0);

    const copy = files.find((file) => file.path === "src/beta.copy.ts");
    assert.ok(copy);
    assert.equal(copy.relocation?.kind, "copy");
    assert.equal(copy.relocation?.similarity, 100);
    assert.equal(copy.oldPath, "src/beta.ts");

    const helpers = files.find((file) => file.path === "src/helpers.ts");
    assert.ok(helpers);
    assert.equal(helpers.relocation?.kind, "rename");
    assert.ok((helpers.relocation?.similarity ?? 0) >= 50);
    assert.ok((helpers.hunks[0]?.lines.length ?? 0) > 0);

    const ours = movedKeys(files);
    const colored = await git(root, [
      "-c",
      "color.diff.oldMoved=magenta",
      "-c",
      "color.diff.newMoved=cyan",
      "diff",
      "--find-renames",
      "--find-copies",
      "--color-moved=plain",
      "--color=always",
      `${base}...${head}`,
    ]);
    assert.deepEqual(ours, movedKeysFromColor(colored));

    const beta = files.find((file) => file.path === "src/beta.ts");
    assert.ok(beta);
    const fromAlpha = beta.hunks
      .flatMap((hunk) => hunk.lines)
      .find((line) => line.moved !== undefined);
    assert.equal(fromAlpha?.moved?.path, "src/alpha.ts");
    const realAdd = beta.hunks
      .flatMap((hunk) => hunk.lines)
      .find((line) => line.text.includes("added = true"));
    assert.equal(realAdd?.moved, undefined);
  });

  it("marks the uncovered suffix when a higher-scoring match claims part of an overlapping block", () => {
    const mkLines = (kind: "add" | "del", texts: string[]) =>
      texts.map((text, idx) => ({
        kind,
        oldNumber: kind === "del" ? idx + 1 : null,
        newNumber: kind === "add" ? idx + 1 : null,
        text,
      }));
    const files: DiffFile[] = [
      {
        path: "del1.ts",
        status: "modified",
        binary: false,
        image: false,
        headerPatch: "",
        patch: "",
        hunks: [
          {
            path: "del1.ts",
            oldStart: 1,
            oldLines: 5,
            newStart: 1,
            newLines: 0,
            header: "@@ -1,5 +1,0 @@",
            patch: "",
            lines: mkLines("del", [
              "const alpha00001 = 1;",
              "const alpha00002 = 2;",
              "const alpha00003 = 3;",
              "const shared0001 = 4;",
              "const shared0002 = 5;",
            ]),
          },
        ],
      },
      {
        path: "del2.ts",
        status: "modified",
        binary: false,
        image: false,
        headerPatch: "",
        patch: "",
        hunks: [
          {
            path: "del2.ts",
            oldStart: 1,
            oldLines: 4,
            newStart: 1,
            newLines: 0,
            header: "@@ -1,4 +1,0 @@",
            patch: "",
            lines: mkLines("del", [
              "const shared0001 = 4;",
              "const shared0002 = 5;",
              "const suffix0001 = 6;",
              "const suffix0002 = 7;",
            ]),
          },
        ],
      },
      {
        path: "add.ts",
        status: "modified",
        binary: false,
        image: false,
        headerPatch: "",
        patch: "",
        hunks: [
          {
            path: "add.ts",
            oldStart: 1,
            oldLines: 0,
            newStart: 1,
            newLines: 7,
            header: "@@ -1,0 +1,7 @@",
            patch: "",
            lines: mkLines("add", [
              "const alpha00001 = 1;",
              "const alpha00002 = 2;",
              "const alpha00003 = 3;",
              "const shared0001 = 4;",
              "const shared0002 = 5;",
              "const suffix0001 = 6;",
              "const suffix0002 = 7;",
            ]),
          },
        ],
      },
    ];
    markMovedLines(files);
    const addedLines = files[2]?.hunks[0]?.lines ?? [];
    assert.equal(addedLines.length, 7);
    for (let i = 0; i < 5; i += 1) {
      assert.equal(addedLines[i]?.moved?.path, "del1.ts");
    }
    assert.deepEqual(addedLines[5]?.moved, { path: "del2.ts", line: 3 });
    assert.deepEqual(addedLines[6]?.moved, { path: "del2.ts", line: 4 });
  });

  it("marks the uncovered prefix when a higher-scoring match claims the suffix of an overlapping block", () => {
    const mkLines = (kind: "add" | "del", texts: string[]) =>
      texts.map((text, idx) => ({
        kind,
        oldNumber: kind === "del" ? idx + 1 : null,
        newNumber: kind === "add" ? idx + 1 : null,
        text,
      }));
    const p1 = "const p1 = 10000;";
    const p2 = "const p2 = 20000;";
    const s1 = "const shared0001 = 1;";
    const s2 = "const shared0002 = 2;";
    const s3 = "const suffixLongLine0000003 = 3;";
    const s4 = "const suffixLongLine0000004 = 4;";
    const files: DiffFile[] = [
      {
        path: "delX.ts",
        status: "modified",
        binary: false,
        image: false,
        headerPatch: "",
        patch: "",
        hunks: [
          {
            path: "delX.ts",
            oldStart: 1,
            oldLines: 4,
            newStart: 1,
            newLines: 0,
            header: "@@ -1,4 +1,0 @@",
            patch: "",
            lines: mkLines("del", [p1, p2, s1, s2]),
          },
        ],
      },
      {
        path: "delY.ts",
        status: "modified",
        binary: false,
        image: false,
        headerPatch: "",
        patch: "",
        hunks: [
          {
            path: "delY.ts",
            oldStart: 1,
            oldLines: 4,
            newStart: 1,
            newLines: 0,
            header: "@@ -1,4 +1,0 @@",
            patch: "",
            lines: mkLines("del", [s1, s2, s3, s4]),
          },
        ],
      },
      {
        path: "add.ts",
        status: "modified",
        binary: false,
        image: false,
        headerPatch: "",
        patch: "",
        hunks: [
          {
            path: "add.ts",
            oldStart: 1,
            oldLines: 0,
            newStart: 1,
            newLines: 6,
            header: "@@ -1,0 +1,6 @@",
            patch: "",
            lines: mkLines("add", [p1, p2, s1, s2, s3, s4]),
          },
        ],
      },
    ];
    markMovedLines(files);
    const addedLines = files[2]?.hunks[0]?.lines ?? [];
    assert.equal(addedLines.length, 6);
    assert.deepEqual(addedLines[0]?.moved, { path: "delX.ts", line: 1 });
    assert.deepEqual(addedLines[1]?.moved, { path: "delX.ts", line: 2 });
    assert.deepEqual(addedLines[2]?.moved, { path: "delY.ts", line: 1 });
    assert.deepEqual(addedLines[3]?.moved, { path: "delY.ts", line: 2 });
    assert.deepEqual(addedLines[4]?.moved, { path: "delY.ts", line: 3 });
    assert.deepEqual(addedLines[5]?.moved, { path: "delY.ts", line: 4 });
  });

  it("handles 500 repeated lines and a 2,500-line moved block quickly with exact marking", () => {
    const repeatedText = 'const repeatedLineWithEnoughAlnums = "0123456789";';
    const buildPair = (texts: string[]): DiffFile[] => [
      {
        path: "from.ts",
        status: "modified",
        binary: false,
        image: false,
        headerPatch: "",
        patch: "",
        hunks: [
          {
            path: "from.ts",
            oldStart: 1,
            oldLines: texts.length,
            newStart: 1,
            newLines: 0,
            header: `@@ -1,${texts.length} +1,0 @@`,
            patch: "",
            lines: texts.map((text, idx) => ({
              kind: "del",
              oldNumber: idx + 1,
              newNumber: null,
              text,
            })),
          },
        ],
      },
      {
        path: "to.ts",
        status: "modified",
        binary: false,
        image: false,
        headerPatch: "",
        patch: "",
        hunks: [
          {
            path: "to.ts",
            oldStart: 1,
            oldLines: 0,
            newStart: 1,
            newLines: texts.length,
            header: `@@ -1,0 +1,${texts.length} @@`,
            patch: "",
            lines: texts.map((text, idx) => ({
              kind: "add",
              oldNumber: null,
              newNumber: idx + 1,
              text,
            })),
          },
        ],
      },
    ];

    const repeated = buildPair(Array.from({ length: 500 }, () => repeatedText));
    const t0 = performance.now();
    markMovedLines(repeated);
    const repeatedMs = performance.now() - t0;
    assert.ok(repeatedMs < 500, `500 repeated lines took ${repeatedMs.toFixed(1)}ms`);
    assert.ok(
      repeated[0]?.hunks[0]?.lines.every(
        (line, idx) => line.moved?.path === "to.ts" && line.moved.line === idx + 1,
      ),
    );
    assert.ok(
      repeated[1]?.hunks[0]?.lines.every(
        (line, idx) => line.moved?.path === "from.ts" && line.moved.line === idx + 1,
      ),
    );

    const repeatedWithUnmatched = buildPair(Array.from({ length: 500 }, () => repeatedText));
    const fromUnmatched = repeatedWithUnmatched[0]?.hunks[0];
    const toUnmatched = repeatedWithUnmatched[1]?.hunks[0];
    assert.ok(fromUnmatched && toUnmatched);
    fromUnmatched.lines.unshift({
      kind: "del",
      oldNumber: 1,
      newNumber: null,
      text: 'const unmatchedDeletedSentinel = "only-in-from";',
    });
    for (let i = 1; i < fromUnmatched.lines.length; i += 1) {
      const line = fromUnmatched.lines[i];
      if (line !== undefined) {
        line.oldNumber = i + 1;
      }
    }
    toUnmatched.lines.unshift({
      kind: "add",
      oldNumber: null,
      newNumber: 1,
      text: 'const unmatchedAddedSentinel = "only-in-to";',
    });
    for (let i = 1; i < toUnmatched.lines.length; i += 1) {
      const line = toUnmatched.lines[i];
      if (line !== undefined) {
        line.newNumber = i + 1;
      }
    }
    const tUnmatched = performance.now();
    markMovedLines(repeatedWithUnmatched);
    const unmatchedMs = performance.now() - tUnmatched;
    assert.ok(
      unmatchedMs < 500,
      `500 repeated lines with an unmatched neighbor took ${unmatchedMs.toFixed(1)}ms`,
    );
    assert.equal(fromUnmatched.lines[0]?.moved, undefined);
    assert.equal(toUnmatched.lines[0]?.moved, undefined);
    assert.ok(
      fromUnmatched.lines
        .slice(1)
        .every((line, idx) => line.moved?.path === "to.ts" && line.moved.line === idx + 2),
    );
    assert.ok(
      toUnmatched.lines
        .slice(1)
        .every((line, idx) => line.moved?.path === "from.ts" && line.moved.line === idx + 2),
    );

    const large = buildPair(
      Array.from({ length: 2_500 }, (_, i) => `export const movedEntry_${i} = "payload_${i}";`),
    );
    const t1 = performance.now();
    markMovedLines(large);
    const largeMs = performance.now() - t1;
    assert.ok(largeMs < 500, `2,500 moved lines took ${largeMs.toFixed(1)}ms`);
    assert.ok(
      large[0]?.hunks[0]?.lines.every(
        (line, idx) => line.moved?.path === "to.ts" && line.moved.line === idx + 1,
      ),
    );
    assert.ok(
      large[1]?.hunks[0]?.lines.every(
        (line, idx) => line.moved?.path === "from.ts" && line.moved.line === idx + 1,
      ),
    );
  });
});

function movedKeys(
  files: readonly {
    path: string;
    hunks: { lines: { kind: string; text: string; moved?: unknown }[] }[];
  }[],
): string[] {
  const keys: string[] = [];
  for (const file of files) {
    for (const hunk of file.hunks) {
      for (const line of hunk.lines) {
        if (line.moved !== undefined && (line.kind === "add" || line.kind === "del")) {
          keys.push(`${file.path}\0${line.kind}\0${line.text}`);
        }
      }
    }
  }
  return keys.sort();
}

function movedKeysFromColor(stdout: string): string[] {
  const keys: string[] = [];
  let path = "";
  for (const line of stdout.split("\n")) {
    const header = /^diff --git a\/(.+) b\/(.+)$/.exec(stripAnsi(line));
    if (header?.[2] !== undefined) {
      path = header[2];
      continue;
    }
    // eslint-disable-next-line no-control-regex -- git color-words output embeds ANSI escapes
    const added = /^(?:\x1b\[36m\+\x1b\[m\x1b\[36m|\x1b\[36m\+)(.*)\x1b\[m$/.exec(line);
    if (added?.[1] !== undefined && !added[1].startsWith("@")) {
      keys.push(`${path}\0add\0${added[1]}`);
      continue;
    }
    // eslint-disable-next-line no-control-regex -- git color-words output embeds ANSI escapes
    const deleted = /^(?:\x1b\[35m-\x1b\[m\x1b\[35m|\x1b\[35m-)(.*)\x1b\[m$/.exec(line);
    if (deleted?.[1] !== undefined) {
      keys.push(`${path}\0del\0${deleted[1]}`);
    }
  }
  return keys.sort();
}

function stripAnsi(line: string): string {
  // eslint-disable-next-line no-control-regex -- stripping ANSI escapes is the whole job
  return line.replaceAll(/\x1b\[[0-9;]*m/g, "");
}
