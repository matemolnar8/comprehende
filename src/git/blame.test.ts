import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, it } from "vite-plus/test";
import { blameFile, parseBlamePorcelain } from "./blame.ts";
import { git } from "./exec.ts";

const roots: string[] = [];

afterAll(() => {
  for (const root of roots) {
    rmSync(root, { recursive: true, force: true });
  }
});

const A = "a".repeat(40);
const B = "b".repeat(40);

describe("parseBlamePorcelain", () => {
  it("reads the sha, author, time and summary of each line", () => {
    const porcelain = [
      `${A} 1 1 2`,
      "author Ada",
      "author-mail <ada@example.com>",
      "author-time 1700000000",
      "summary Add the first lines",
      "filename a.ts",
      "\tone",
      `${A} 2 2`,
      "author Ada",
      "author-time 1700000000",
      "summary Add the first lines",
      "filename a.ts",
      "\ttwo",
      `${B} 1 3 1`,
      "author Ben",
      "author-time 1700000100",
      "summary summary of a fix",
      "previous 0000000000000000000000000000000000000000 a.ts",
      "filename a.ts",
      "\tsummary three",
      "",
    ].join("\n");
    assert.deepEqual(parseBlamePorcelain(porcelain), [
      {
        sha: A,
        author: "Ada",
        timestamp: 1700000000,
        summary: "Add the first lines",
        line: 1,
        text: "one",
      },
      {
        sha: A,
        author: "Ada",
        timestamp: 1700000000,
        summary: "Add the first lines",
        line: 2,
        text: "two",
      },
      {
        sha: B,
        author: "Ben",
        timestamp: 1700000100,
        summary: "summary of a fix",
        line: 3,
        text: "summary three",
      },
    ]);
  });

  it("reuses commit metadata across repeated commits in --porcelain output", () => {
    const porcelain = [
      `${A} 1 1 1`,
      "author Ada",
      "author-mail <ada@example.com>",
      "author-time 1700000000",
      "summary Add the first lines",
      "filename a.ts",
      "\tone",
      `${B} 1 2 1`,
      "author Ben",
      "author-time 1700000100",
      "summary Fix line two",
      "filename a.ts",
      "\ttwo",
      `${A} 2 3 1`,
      "\tthree",
      "",
    ].join("\n");
    assert.deepEqual(parseBlamePorcelain(porcelain), [
      {
        sha: A,
        author: "Ada",
        timestamp: 1700000000,
        summary: "Add the first lines",
        line: 1,
        text: "one",
      },
      {
        sha: B,
        author: "Ben",
        timestamp: 1700000100,
        summary: "Fix line two",
        line: 2,
        text: "two",
      },
      {
        sha: A,
        author: "Ada",
        timestamp: 1700000000,
        summary: "Add the first lines",
        line: 3,
        text: "three",
      },
    ]);
  });
});

describe("blameFile", () => {
  it("matches git blame --line-porcelain across multi-line and repeated commits", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-blame-"));
    roots.push(root);
    await git(root, ["init", "-q"]);
    await git(root, ["config", "user.email", "ada@example.com"]);
    await git(root, ["config", "user.name", "Ada"]);

    const file = join(root, "notes.txt");
    await writeFile(file, "line one\nline two\nline three\nline four\n");
    await git(root, ["add", "notes.txt"]);
    await git(root, ["commit", "-q", "-m", "Add initial lines"], {
      env: {
        GIT_AUTHOR_DATE: "1700000000 +0000",
        GIT_COMMITTER_DATE: "1700000000 +0000",
      },
    });
    const firstSha = (await git(root, ["rev-parse", "HEAD"])).trim();

    await git(root, ["config", "user.email", "ben@example.com"]);
    await git(root, ["config", "user.name", "Ben"]);
    await writeFile(file, "line one\nline two edited\nline three\nline four\n");
    await git(root, ["add", "notes.txt"]);
    await git(root, ["commit", "-q", "-m", "Edit middle line"], {
      env: {
        GIT_AUTHOR_DATE: "1700000100 +0000",
        GIT_COMMITTER_DATE: "1700000100 +0000",
      },
    });
    const secondSha = (await git(root, ["rev-parse", "HEAD"])).trim();

    const actual = await blameFile(root, "HEAD", "notes.txt");
    const linePorcelain = await git(root, ["blame", "--line-porcelain", "HEAD", "--", "notes.txt"]);

    assert.deepEqual(actual, parseBlamePorcelain(linePorcelain));
    assert.deepEqual(actual, [
      {
        sha: firstSha,
        author: "Ada",
        timestamp: 1700000000,
        summary: "Add initial lines",
        line: 1,
        text: "line one",
      },
      {
        sha: secondSha,
        author: "Ben",
        timestamp: 1700000100,
        summary: "Edit middle line",
        line: 2,
        text: "line two edited",
      },
      {
        sha: firstSha,
        author: "Ada",
        timestamp: 1700000000,
        summary: "Add initial lines",
        line: 3,
        text: "line three",
      },
      {
        sha: firstSha,
        author: "Ada",
        timestamp: 1700000000,
        summary: "Add initial lines",
        line: 4,
        text: "line four",
      },
    ]);
  });
});
