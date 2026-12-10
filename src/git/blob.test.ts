import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, it } from "vite-plus/test";
import { createImageRepo } from "../test/image-repo.ts";
import {
  parseCatFileBatchCheck,
  partitionBlobChunks,
  readBlob,
  readBlobs,
  resolveImageBlob,
} from "./blob.ts";
import { MAX_BUFFER, git } from "./exec.ts";

const roots: string[] = [];

afterAll(() => {
  for (const root of roots) {
    rmSync(root, { recursive: true, force: true });
  }
});

async function makeTestRepo(): Promise<{ root: string; head: string; binary: Buffer }> {
  const root = await mkdtemp(join(tmpdir(), "comprehende-blob-batch-"));
  roots.push(root);
  await git(root, ["init", "-q"]);
  await git(root, ["config", "user.email", "test@example.com"]);
  await git(root, ["config", "user.name", "Test"]);

  const sub = join(root, "..", `sub-${Date.now()}-${Math.random().toString(16).slice(2)}`);
  roots.push(sub);
  await mkdir(sub);
  await git(sub, ["init", "-q"]);
  await git(sub, ["config", "user.email", "test@example.com"]);
  await git(sub, ["config", "user.name", "Test"]);
  await writeFile(join(sub, "README.md"), "sub\n");
  await git(sub, ["add", "."]);
  await git(sub, ["commit", "-q", "-m", "sub"]);
  const subSha = (await git(sub, ["rev-parse", "HEAD"])).trim();

  const binary = Buffer.from([0x00, 0x0a, 0x0d, 0xff, 0xfe, 0x89, 0x50, 0x4e, 0x47, 0x00, 0x0a]);
  await mkdir(join(root, "my docs"), { recursive: true });
  await writeFile(join(root, "empty.txt"), "");
  await writeFile(join(root, "utf8.txt"), "héllo 🚀 日本語\nsecond line");
  await writeFile(join(root, "raw.bin"), binary);
  await writeFile(join(root, "my docs/café notes.txt"), "spaced utf8\n");

  await git(root, ["add", "."]);
  await git(root, ["update-index", "--add", "--cacheinfo", `160000,${subSha},vendor/sub`]);
  await git(root, ["commit", "-q", "-m", "init"]);
  const head = (await git(root, ["rev-parse", "HEAD"])).trim();
  return { root, head, binary };
}

describe("readBlobs", () => {
  it("reads text, empty, multi-byte UTF-8, binary, missing, directory, submodule, and duplicate specs in one batch", async () => {
    const { root, head, binary } = await makeTestRepo();
    const specs = [
      { ref: head, path: "empty.txt" },
      { ref: head, path: "utf8.txt" },
      { ref: head, path: "raw.bin" },
      { ref: head, path: "my docs/café notes.txt" },
      { ref: head, path: "does-not-exist.txt" },
      { ref: head, path: "my docs" },
      { ref: head, path: "vendor/sub" },
      { ref: head, path: "utf8.txt" },
      { ref: "deadbeefdeadbeefdeadbeefdeadbeefdeadbeef", path: "empty.txt" },
    ];

    const results = await readBlobs(root, specs);
    assert.equal(results.length, specs.length);
    assert.deepEqual(results[0], Buffer.alloc(0));
    assert.deepEqual(results[1], Buffer.from("héllo 🚀 日本語\nsecond line", "utf8"));
    assert.deepEqual(results[2], binary);
    assert.deepEqual(results[3], Buffer.from("spaced utf8\n", "utf8"));
    assert.equal(results[4], undefined);
    assert.equal(results[5], undefined);
    assert.equal(results[6], undefined);
    assert.deepEqual(results[7], results[1]);
    assert.equal(results[8], undefined);

    // Byte-for-byte parity with single readBlob calls.
    assert.deepEqual(results[1], await readBlob(root, head, "utf8.txt"));
    assert.deepEqual(results[2], await readBlob(root, head, "raw.bin"));
    assert.deepEqual(results[3], await readBlob(root, head, "my docs/café notes.txt"));
  });

  it("returns an empty array for empty specs", async () => {
    const { root } = await makeTestRepo();
    assert.deepEqual(await readBlobs(root, []), []);
  });

  it("rejects bad refs and paths before calling git", async () => {
    const { root, head } = await makeTestRepo();
    await assert.rejects(() => readBlobs(root, [{ ref: "", path: "empty.txt" }]), /non-empty/);
    await assert.rejects(
      () => readBlobs(root, [{ ref: "-bad", path: "empty.txt" }]),
      /invalid git ref/,
    );
    await assert.rejects(
      () => readBlobs(root, [{ ref: "a\0b", path: "empty.txt" }]),
      /invalid git ref/,
    );
    await assert.rejects(() => readBlobs(root, [{ ref: head, path: "" }]), /invalid path/);
    await assert.rejects(
      () => readBlobs(root, [{ ref: head, path: "/etc/passwd" }]),
      /invalid path/,
    );
    await assert.rejects(() => readBlobs(root, [{ ref: head, path: "../escape" }]), /invalid path/);
    await assert.rejects(() => readBlobs(root, [{ ref: head, path: "a\0b" }]), /invalid path/);
  });

  it("resolves raw and Git LFS image blobs read in batch", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-blob-lfs-"));
    roots.push(root);
    const repo = await createImageRepo(join(root, "repo"));
    const [shotRaw, lfsRaw] = await readBlobs(repo.root, [
      { ref: repo.head, path: "assets/shot.png" },
      { ref: repo.head, path: "shots/home.png" },
    ]);
    assert.ok(shotRaw !== undefined);
    assert.ok(lfsRaw !== undefined);

    const shot = await resolveImageBlob(repo.root, "assets/shot.png", shotRaw);
    assert.equal(shot.ok, true);
    if (shot.ok) {
      assert.equal(shot.lfs, false);
      assert.equal(shot.mediaType, "image/png");
      assert.deepEqual(shot.bytes, repo.shotNew);
    }

    const lfs = await resolveImageBlob(repo.root, "shots/home.png", lfsRaw);
    assert.equal(lfs.ok, true);
    if (lfs.ok) {
      assert.equal(lfs.lfs, true);
      assert.equal(lfs.mediaType, "image/png");
      assert.deepEqual(lfs.bytes, repo.lfsNew);
    }

    await rm(join(repo.root, ".git/lfs"), { recursive: true, force: true });
    const missingLfs = await resolveImageBlob(repo.root, "shots/home.png", lfsRaw);
    assert.equal(missingLfs.ok, false);
  });

  it("skips oversize blobs and partitions reads across bounded chunks", async () => {
    const { root, head, binary } = await makeTestRepo();
    const specs = [
      { ref: head, path: "empty.txt" }, // 0 bytes
      { ref: head, path: "raw.bin" }, // 11 bytes
      { ref: head, path: "my docs/café notes.txt" }, // 12 bytes
      { ref: head, path: "utf8.txt" }, // 33 bytes -> oversize when cap is 20
    ];

    const results = await readBlobs(root, specs, 20);
    assert.deepEqual(results, [
      Buffer.alloc(0),
      binary,
      Buffer.from("spaced utf8\n", "utf8"),
      undefined,
    ]);
  });

  it("filters missing, non-blob, and >MAX_BUFFER entries in batch-check and chunks large batches", () => {
    const queries = [
      "HEAD:ok.txt",
      "HEAD:exact.bin",
      "HEAD:oversize.bin",
      "HEAD:dir",
      "HEAD:missing.txt",
      "HEAD:sub",
    ];
    const checkOut = Buffer.from(
      [
        "blob 42",
        `blob ${MAX_BUFFER}`,
        `blob ${MAX_BUFFER + 1}`,
        "tree 120",
        "HEAD:missing.txt missing",
        `${"a".repeat(40)} submodule`,
        "",
      ].join("\n"),
      "utf8",
    );
    assert.deepEqual(parseCatFileBatchCheck(checkOut, queries), [
      42,
      MAX_BUFFER,
      undefined,
      undefined,
      undefined,
      undefined,
    ]);

    const half = MAX_BUFFER / 2;
    const chunks = partitionBlobChunks([
      { id: "a", size: half - 10 },
      { id: "b", size: 10 },
      { id: "c", size: 1 },
      { id: "d", size: MAX_BUFFER },
      { id: "e", size: 0 },
    ]);
    assert.deepEqual(
      chunks.map((chunk) => chunk.map((entry) => entry.id)),
      [["a", "b"], ["c"], ["d"], ["e"]],
    );
  });
});
