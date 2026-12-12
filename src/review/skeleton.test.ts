import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, it } from "vite-plus/test";
import { cmdIndex, cmdReview, cmdValidate } from "../cli/commands.ts";
import { createExampleRepo } from "../test/example-repo.ts";
import { coverReview } from "./coverage.ts";
import { skeletonDocument, skeletonPaths } from "./skeleton.ts";
import { reviewFileBody } from "./write.ts";

const roots: string[] = [];

afterAll(() => {
  for (const root of roots) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe("skeletonDocument", () => {
  it("covers every index hunk", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-skeleton-"));
    roots.push(root);
    const repo = await createExampleRepo(root);
    const index = await cmdIndex(repo.root, repo.base, repo.head);
    const document = skeletonDocument(index);

    assert.ok(index.hunks.length > 0);
    assert.deepEqual(document.source, index.source);
    assert.equal(document.groups.length, 1);
    const paths = skeletonPaths(index);
    assert.deepEqual(document.groups[0]?.hunkRefs, paths);
    assert.ok(paths.length < index.hunks.length);
    for (const hunk of index.hunks) {
      assert.ok(paths.includes(hunk.path));
    }
  });
});

describe("cmdReview", () => {
  it("writes a covering skeleton that validate rejects until stub prose is filled", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-review-cmd-"));
    roots.push(root);
    const repo = await createExampleRepo(root);
    const dataPath = join(root, "out", "review.json");
    const index = await cmdIndex(repo.root, repo.base, repo.head);
    const { document } = await cmdReview(repo.root, dataPath, repo.base, repo.head);
    const raw: unknown = JSON.parse(await readFile(dataPath, "utf8"));

    assert.ok(isRecord(raw));
    const paths = skeletonPaths(index);
    assert.ok(Array.isArray(raw.groups));
    const writtenGroup = raw.groups[0];
    assert.ok(isRecord(writtenGroup));
    assert.deepEqual(writtenGroup.hunkRefs, paths);
    assert.deepEqual(
      document.groups[0]?.hunkRefs,
      paths.map((path) => ({ path })),
    );
    const { coverage } = await coverReview(repo.root, document);
    assert.equal(coverage.unassigned.length, 0);
    assert.equal(coverage.stale.length, 0);
    assert.equal(coverage.assignedHunks, index.hunks.length);
    const app = coverage.groups[0]?.hunks.filter((hunk) => hunk.path === "src/app.ts") ?? [];
    assert.equal(app.length, index.hunks.filter((hunk) => hunk.path === "src/app.ts").length);
    assert.ok(app.length >= 2);

    await assert.rejects(() => cmdValidate(repo.root, dataPath), /draft:/);

    const filled = {
      ...document,
      title: "Example changes",
      summary: "Updates app, helpers, types, and docs.",
      groups: document.groups.map(({ why: _why, ...group }) => ({
        ...group,
        summary: "Covers all changed files in the example diff.",
      })),
    };
    await writeFile(dataPath, reviewFileBody(filled));
    const validated = await cmdValidate(repo.root, dataPath);
    assert.equal(validated.assignedHunks, index.hunks.length);
  });
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
