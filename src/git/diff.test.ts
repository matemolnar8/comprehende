import { parsePatchFiles } from "@pierre/diffs";
import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "vite-plus/test";
import {
  classifyDiffFiles,
  filePatchFromGit,
  findDiffFile,
  parseUnifiedDiff,
  readDiff,
  readHunkIndex,
  readPathDiff,
  toHunkRef,
  unquoteGitPath,
} from "./diff.ts";
import { git } from "./exec.ts";
import {
  initEmptyRepo,
  APP_SECRET,
  createLockfileRepo,
  LOCKFILE_SECRET,
} from "../test/init-repo.ts";
import { tempRoots } from "../test/temp-roots.ts";

const SAMPLE = `diff --git a/src/app.ts b/src/app.ts
index 111..222 100644
--- a/src/app.ts
+++ b/src/app.ts
@@ -1,3 +1,4 @@
 export const name = "app";
+export const extra = true;
 export function start() {
   return name;
@@ -20,3 +21,4 @@ export function end() {
   return "end";
 }
+export const tail = 1;
diff --git a/src/util.ts b/src/helpers.ts
similarity index 80%
rename from src/util.ts
rename to src/helpers.ts
index 111..222 100644
--- a/src/util.ts
+++ b/src/helpers.ts
@@ -1,3 +1,3 @@
-export const label = "util";
+export const label = "helpers";
 export function help() {
   return 1;
diff --git a/assets/dot.bin b/assets/dot.bin
index 111..222 100644
Binary files a/assets/dot.bin and b/assets/dot.bin differ
`;

describe("parseUnifiedDiff", () => {
  it("parses multi-hunk files, renames, and skips binaries", () => {
    const files = parseUnifiedDiff(SAMPLE);
    assert.equal(files.length, 3);

    const app = files[0];
    assert.ok(app);
    assert.equal(app.path, "src/app.ts");
    assert.equal(app.hunks.length, 2);
    assert.equal(app.hunks[0]?.oldStart, 1);
    assert.equal(app.hunks[0]?.newStart, 1);
    assert.equal(app.hunks[1]?.oldStart, 20);
    assert.equal(
      app.hunks[0]?.lines.some((line) => line.kind === "add" && line.text.includes("extra")),
      true,
    );

    const renamed = files[1];
    assert.ok(renamed);
    assert.equal(renamed.status, "renamed");
    assert.equal(renamed.oldPath, "src/util.ts");
    assert.equal(renamed.path, "src/helpers.ts");
    assert.equal(renamed.hunks[0]?.oldPath, "src/util.ts");
    assert.deepEqual(renamed.relocation, { kind: "rename", similarity: 80 });

    const binary = files[2];
    assert.ok(binary);
    assert.equal(binary.binary, true);
    assert.equal(binary.image, false);
    assert.equal(binary.hunks.length, 0);
  });

  it("keeps git's file patches as slices of the original diff", () => {
    const files = parseUnifiedDiff(SAMPLE);
    assert.equal(files.map((file) => file.patch).join(""), SAMPLE);
    assert.equal(files[0]?.patch.includes("index 111..222 100644"), true);
    assert.equal(files[0]?.headerPatch.startsWith("diff --git a/src/app.ts b/src/app.ts\n"), true);
    assert.equal(files[0]?.headerPatch.includes("@@"), false);
    assert.equal(files[0]?.hunks[0]?.patch.startsWith("@@ -1,3 +1,4 @@\n"), true);

    const copyAndPure = parseUnifiedDiff(`diff --git a/src/util.ts b/src/util.copy.ts
similarity index 100%
copy from src/util.ts
copy to src/util.copy.ts
diff --git a/src/keep.ts b/lib/keep.ts
similarity index 100%
rename from src/keep.ts
rename to lib/keep.ts
diff --git "a/src/old name.ts" "b/src/new name.ts"
similarity index 90%
rename from "src/old name.ts"
rename to "src/new name.ts"
`);
    const copied = copyAndPure[0];
    assert.ok(copied);
    assert.equal(copied.status, "renamed");
    assert.deepEqual(copied.relocation, { kind: "copy", similarity: 100 });
    assert.equal(copied.oldPath, "src/util.ts");
    assert.equal(copied.path, "src/util.copy.ts");
    assert.equal(copied.hunks.length, 1);
    assert.equal(copied.hunks[0]?.header, "relocation");
    assert.equal(copied.hunks[0]?.lines.length, 0);

    const moved = copyAndPure[1];
    assert.ok(moved);
    assert.deepEqual(moved.relocation, { kind: "rename", similarity: 100 });
    assert.equal(moved.oldPath, "src/keep.ts");
    assert.equal(moved.path, "lib/keep.ts");

    const quoted = copyAndPure[2];
    assert.ok(quoted);
    assert.equal(quoted.oldPath, "src/old name.ts");
    assert.equal(quoted.path, "src/new name.ts");
    assert.equal(quoted.relocation?.similarity, 90);

    const first = files[0];
    const firstHunk = first?.hunks[0];
    assert.ok(first);
    assert.ok(firstHunk);
    const subset = filePatchFromGit(first, [firstHunk]);
    assert.equal(subset.includes("index 111..222 100644"), true);
    assert.equal(subset.includes("export const extra = true;"), true);
    assert.equal(subset.includes("export const tail = 1;"), false);
    assert.equal(filePatchFromGit(first, first.hunks), first.patch);
    const parsed = parsePatchFiles(first.patch, "git");
    assert.equal(parsed[0]?.files[0]?.name, "src/app.ts");
    assert.equal(parsed[0]?.files[0]?.hunks.length, 2);
  });

  it("omits similarity when a similarity index header line is malformed", () => {
    const parsed = parseUnifiedDiff(
      [
        "diff --git a/src/a.ts b/src/b.ts",
        "similarity index nope%",
        "rename from src/a.ts",
        "rename to src/b.ts",
        "",
      ].join("\n"),
    );
    assert.equal(parsed.length, 1);
    assert.deepEqual(parsed[0]?.relocation, { kind: "rename" });
  });
});

const IMAGE_SAMPLE = `diff --git a/assets/shot.png b/assets/shot.png
index 111..222 100644
Binary files a/assets/shot.png and b/assets/shot.png differ
diff --git a/shots/home.png b/shots/home.png
index 111..222 100644
--- a/shots/home.png
+++ b/shots/home.png
@@ -1,3 +1,3 @@
 version https://git-lfs.github.com/spec/v1
-oid sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
+oid sha256:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
 size 12
`;

const TEXT_PNG_SAMPLE = `diff --git a/shots/welcome.png b/shots/welcome.png
index 111..222 100644
--- a/shots/welcome.png
+++ b/shots/welcome.png
@@ -88,3 +88,3 @@
 context
-old
+new
@@ -156,2 +156,2 @@
 more
-before
+after
`;

describe("a file that became a symlink", () => {
  const typeChange = (removed: string) =>
    `diff --git a/x.md b/x.md
deleted file mode 100644
index 111..000
${removed}diff --git a/x.md b/x.md
new file mode 120000
index 000..222
--- /dev/null
+++ b/x.md
@@ -0,0 +1 @@
+y.md
\\ No newline at end of file
`;

  it("is one modified file whose patch Pierre reads", () => {
    const text = typeChange("--- a/x.md\n+++ /dev/null\n@@ -1,2 +0,0 @@\n-one\n-two\n");
    const [file, ...rest] = parseUnifiedDiff(text);
    assert.ok(file);
    assert.deepEqual(rest, []);
    assert.equal(file.status, "modified");
    assert.deepEqual(
      file.hunks.map((hunk) => hunk.lines.map((line) => `${line.kind} ${line.text}`)),
      [["del one", "del two", "add y.md"]],
    );
    const pierre = parsePatchFiles(file.patch).flatMap((patch) => patch.files);
    assert.deepEqual(
      pierre.map((entry) => [entry.name, entry.hunks.length, entry.hunks[0]?.deletionCount]),
      [["x.md", 1, 2]],
    );
  });

  it("keeps the link target when the old file was empty", () => {
    const [file, ...rest] = parseUnifiedDiff(typeChange(""));
    assert.deepEqual(rest, []);
    assert.equal(file?.hunks[0]?.header, "@@ -0,0 +1,1 @@");
    assert.equal(file?.hunks[0]?.lines.length, 1);
  });
});

describe("classifyDiffFiles", () => {
  it("turns binary and LFS pointer image files into one image hunk", () => {
    const files = classifyDiffFiles(parseUnifiedDiff(IMAGE_SAMPLE));
    assert.equal(files.length, 2);

    const binary = files[0];
    assert.ok(binary);
    assert.equal(binary.image, true);
    assert.equal(binary.hunks.length, 1);
    assert.equal(binary.hunks[0]?.oldStart, 0);
    assert.equal(binary.hunks[0]?.newStart, 0);
    assert.equal(binary.hunks[0]?.header, "image");

    const lfs = files[1];
    assert.ok(lfs);
    assert.equal(lfs.binary, false);
    assert.equal(lfs.image, true);
    assert.equal(lfs.hunks.length, 1);
    assert.equal(lfs.hunks[0]?.path, "shots/home.png");
  });

  it("turns a text-diffed image path into one image hunk", () => {
    const files = classifyDiffFiles(parseUnifiedDiff(TEXT_PNG_SAMPLE));
    assert.equal(files.length, 1);
    const png = files[0];
    assert.ok(png);
    assert.equal(png.binary, false);
    assert.equal(png.image, true);
    assert.equal(png.hunks.length, 1);
    assert.equal(png.hunks[0]?.oldStart, 0);
    assert.equal(png.hunks[0]?.newStart, 0);
    assert.equal(png.hunks[0]?.header, "image");
  });

  it("leaves non-image binaries without hunks", () => {
    const files = classifyDiffFiles(parseUnifiedDiff(SAMPLE));
    const binary = files[2];
    assert.ok(binary);
    assert.equal(binary.image, false);
    assert.equal(binary.hunks.length, 0);
  });
});

const roots = tempRoots();

describe("readDiff", () => {
  it("reads a ref name again after it moves", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-moving-ref-"));
    roots.push(root);
    const repo = await createLockfileRepo(root);
    const before = await readDiff(repo.root, repo.base, "HEAD");
    assert.equal(
      before.some((file) => file.path === "later.ts"),
      false,
    );

    await writeFile(join(root, "later.ts"), "export const later = 1;\n", "utf8");
    await git(root, ["add", "later.ts"]);
    await git(root, ["commit", "-m", "Later"]);
    const after = await readDiff(repo.root, repo.base, "HEAD");
    assert.equal(
      after.some((file) => file.path === "later.ts"),
      true,
    );
  });
  it("keeps the most recently used diff when the cache is full", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-diff-cache-"));
    roots.push(root);
    await initEmptyRepo(root);
    const shas: string[] = [];
    for (let i = 0; i < 6; i += 1) {
      await writeFile(join(root, "count.txt"), `${i}\n`, "utf8");
      await git(root, ["add", "count.txt"]);
      await git(root, ["commit", "-m", `Commit ${i}`]);
      shas.push((await git(root, ["rev-parse", "HEAD"])).trim());
    }
    const [base, ...heads] = shas;
    assert.ok(base !== undefined);
    const read = (i: number) => readDiff(root, base, heads[i] ?? base);

    const first = read(0);
    await Promise.all([first, read(1), read(2), read(3)]);
    assert.equal(read(0), first);
    await read(4);
    assert.equal(read(0), first);
  });
});

describe("lockfile diffs", () => {
  it("stubs lockfiles without patch text and loads them by path", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-lock-"));
    roots.push(root);
    const repo = await createLockfileRepo(root);
    const files = await readDiff(repo.root, repo.base, repo.head);
    const encoded = JSON.stringify(files);
    assert.equal(encoded.includes(LOCKFILE_SECRET), false);
    assert.equal(encoded.includes(APP_SECRET), true);

    const lock = files.find((file) => file.path === "package-lock.json");
    assert.ok(lock);
    assert.equal(lock.patch, "");
    assert.equal(lock.hunks.length, 0);
    assert.ok((lock.added ?? 0) > 0);

    const yarn = files.find((file) => file.path === "apps/web/yarn.lock");
    assert.ok(yarn);
    assert.equal(yarn.patch, "");

    const app = files.find((file) => file.path === "src/app.ts");
    assert.ok(app);
    assert.equal(app.patch.includes(APP_SECRET), true);

    const bun = files.find((file) => file.path === "bun.lockb");
    assert.ok(bun);
    assert.equal(bun.binary, true);
    assert.equal(bun.hunks.length, 0);

    const live = await readPathDiff(repo.root, repo.base, repo.head, "package-lock.json");
    assert.ok(live);
    assert.equal(live.patch.includes(LOCKFILE_SECRET), true);
    assert.equal(live.patch.startsWith("diff --git "), true);

    const index = await readHunkIndex(repo.root, repo.base, repo.head);
    assert.equal(JSON.stringify(index).includes(LOCKFILE_SECRET), false);
    assert.equal(
      index.hunks.some((hunk) => hunk.path === "package-lock.json"),
      false,
    );
    assert.ok(
      index.skipped.some((item) => item.path === "package-lock.json" && item.reason === "lockfile"),
    );
    assert.ok(
      index.skipped.some(
        (item) => item.path === "apps/web/yarn.lock" && item.reason === "lockfile",
      ),
    );
    assert.ok(index.skipped.some((item) => item.path === "bun.lockb"));
  });

  it("reads the whole range from a subdirectory", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-lock-subdir-"));
    roots.push(root);
    const repo = await createLockfileRepo(root);
    const fromRoot = await readDiff(root, repo.base, repo.head);
    assert.ok(fromRoot.some((file) => file.path === "src/app.ts"));
    assert.deepEqual(await readDiff(join(root, "apps/web"), repo.base, repo.head), fromRoot);
  });

  it("reads binary lockfile paths when git config turns off diff prefixes", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-lock-noprefix-"));
    roots.push(root);
    const repo = await createLockfileRepo(root);
    await git(root, ["config", "diff.noprefix", "true"]);
    const files = await readDiff(root, repo.base, repo.head);
    assert.equal(files.find((file) => file.binary)?.path, "bun.lockb");
  });

  it("keeps a changed file that a lockfile was copied from", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-lock-copy-"));
    roots.push(root);
    await initEmptyRepo(root);
    const lines = Array.from({ length: 20 }, (_, i) => `example.com/mod${i} v1.0.${i}\n`).join("");
    const source = join(root, "deps.txt");
    await writeFile(source, lines, "utf8");
    await git(root, ["add", "."]);
    await git(root, ["commit", "-m", "Base"]);
    const base = (await git(root, ["rev-parse", "HEAD"])).trim();

    await writeFile(join(root, "go.sum"), `${lines}copied v1\n`, "utf8");
    await writeFile(source, `${lines}edited v1\nedited v2\n`, "utf8");
    await git(root, ["add", "."]);
    await git(root, ["commit", "-m", "Copy to a lockfile"]);

    const files = await readDiff(root, base, "HEAD");
    assert.deepEqual(
      files.map((file) => file.path),
      ["deps.txt", "go.sum"],
    );
    assert.equal(files[0]?.hunks.length, 1);
    const lock = files[1];
    assert.equal(lock?.oldPath, "deps.txt");
    assert.equal(lock?.relocation?.kind, "copy");
    assert.deepEqual([lock?.added, lock?.removed, lock?.patch], [1, 0, ""]);
  });
});

describe("findDiffFile", () => {
  const copy = { path: "src/beta.copy.ts", oldPath: "src/beta.ts" };
  const source = { path: "src/beta.ts" };

  it("keeps the source when a copy is listed first", () => {
    assert.equal(findDiffFile([copy, source], "src/beta.ts"), source);
    assert.equal(findDiffFile([copy, source], "src/beta.copy.ts"), copy);
  });

  it("follows a unique old path", () => {
    assert.equal(findDiffFile([copy], "src/beta.ts"), copy);
  });
});

describe("quoted file names", () => {
  it("reads paths git quotes and resolves their hunk refs", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-quoted-"));
    roots.push(root);
    await initEmptyRepo(root);
    const quoted = 'quo"te.txt';
    const modeOnly = 'mode"only.sh';
    const control = "bell\u0007caf\u00e9.txt";
    const renamed = "back\\slash.txt";
    await writeFile(join(root, quoted), "one\n", "utf8");
    await writeFile(join(root, modeOnly), "echo hi\n", "utf8");
    await writeFile(join(root, "plain.txt"), "a\nb\nc\nd\ne\n", "utf8");
    await git(root, ["add", "."]);
    await git(root, ["commit", "-m", "Base"]);
    const base = (await git(root, ["rev-parse", "HEAD"])).trim();

    await writeFile(join(root, quoted), "one\ntwo\n", "utf8");
    await writeFile(join(root, control), "new\n", "utf8");
    await git(root, ["mv", "plain.txt", renamed]);
    await git(root, ["add", "."]);
    await git(root, ["update-index", "--chmod=+x", modeOnly]);
    await git(root, ["commit", "-m", "Head"]);

    const files = await readDiff(root, base, "HEAD");
    assert.deepEqual(
      files.map((file) => file.path).sort(),
      [renamed, control, modeOnly, quoted].sort(),
    );
    assert.equal(files.find((file) => file.path === renamed)?.oldPath, "plain.txt");

    const index = await readHunkIndex(root, base, "HEAD");
    const ref = index.hunks.find((hunk) => hunk.path === quoted);
    assert.deepEqual(ref, { path: quoted, oldStart: 1, oldLines: 1, newStart: 1, newLines: 2 });
    const live = await readPathDiff(root, base, "HEAD", quoted);
    assert.deepEqual(live?.hunks.map(toHunkRef), [ref]);
  });

  it("decodes C-style escapes and octal UTF-8 bytes", () => {
    assert.equal(
      unquoteGitPath(String.raw`"caf\303\251 \a\b\t\n\v\f\r\"\\.txt"`),
      'caf\u00e9 \u0007\b\t\n\v\f\r"\\.txt',
    );
    assert.equal(unquoteGitPath("plain name.txt"), "plain name.txt");
  });
});
