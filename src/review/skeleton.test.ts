import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "vite-plus/test";
import { cmdIndex } from "../cli/commands.ts";
import { createExampleRepo } from "../test/example-repo.ts";
import { skeletonDocument, skeletonPaths } from "./draft.ts";
import { tempRoots } from "../test/temp-roots.ts";

const roots = tempRoots();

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
