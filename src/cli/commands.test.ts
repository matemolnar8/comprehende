import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { access, chmod, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "vite-plus/test";
import {
  cmdDigest,
  cmdIndex,
  cmdPregroup,
  cmdRefresh,
  cmdReview,
  cmdShow,
  cmdValidate,
} from "./commands.ts";
import { run } from "./main.ts";
import type { ApiReview } from "../api/types.ts";
import { git } from "../git/exec.ts";
import { coverReview } from "../review/coverage.ts";
import { skeletonPaths } from "../review/draft.ts";
import { reviewFileBody } from "../review/load.ts";
import { formatStoredHunkRef } from "../schema/identity.ts";
import { isLockfilePath } from "../schema/lockfile.ts";
import type { ReviewDocument } from "../schema/types.ts";
import { createExampleRepo, SECRET_ADD } from "../test/example-repo.ts";
import {
  commitRepo,
  createLockfileRepo,
  initEmptyRepo,
  LOCKFILE_SECRET,
  writeRepoFiles,
} from "../test/init-repo.ts";
import { tempRoots } from "../test/temp-roots.ts";

// The git log shim is a bash script on PATH. Windows spawns only git.exe, so those tests run on POSIX.
const itWithGitLog = it.skipIf(process.platform === "win32");
const roots = tempRoots();

describe("cmdReview git work", { concurrent: false }, () => {
  itWithGitLog(
    "pins the range once and writes a skeleton validate rejects until filled",
    async () => {
      const root = await mkdtemp(join(tmpdir(), "comprehende-review-git-"));
      roots.push(root);
      const repo = await createExampleRepo(join(root, "repo"));
      const index = await cmdIndex(repo.root, repo.base, repo.head);
      const dataPath = join(root, "out", "review.json");

      await withGitLog(join(root, "shim"), async (log) => {
        const { document, index: reviewed } = await cmdReview(
          repo.root,
          dataPath,
          repo.base,
          "main",
        );
        const calls = await log.read();
        assert.deepEqual(tally(calls), {
          revParse: 2,
          nameOnly: 1,
          nameStatus: 0,
          unified: 1,
          numstat: 0,
          grep: 0,
          checkAttr: 0,
          mergeBase: 0,
          other: 0,
        });
        assert.deepEqual(
          calls
            .filter((argv) => gitCommand(argv) === "rev-parse")
            .map((argv) => argv.at(-1))
            .sort((a, b) => (a ?? "").localeCompare(b ?? "")),
          [`${repo.base}^{commit}`, "main^{commit}"].sort((a, b) => a.localeCompare(b)),
        );
        const unified = calls.find((argv) => gitCommand(argv) === "diff" && argv.includes("-U3"));
        assert.equal(
          unified?.find((arg) => arg.includes("...")),
          `${repo.base}...${repo.head}`,
        );
        assert.equal(document.source.baseRef, repo.base);
        assert.equal(document.source.headRef, "main");
        assert.equal(document.source.range, `${repo.base}...main`);
        assert.deepEqual(reviewed.hunks, index.hunks);
        assert.deepEqual(reviewed.skipped, index.skipped);
        assert.deepEqual(
          document.groups[0]?.hunkRefs,
          skeletonPaths(index).map((path) => ({ path })),
        );
        assert.ok(
          reviewed.skipped.some(
            (item) => item.path === "assets/dot.bin" && item.reason === "binary",
          ),
        );

        await log.clear();
        await assert.rejects(() => cmdValidate(repo.root, dataPath), /draft:/);
        assert.deepEqual(tally(await log.read()), {
          revParse: 2,
          nameOnly: 1,
          nameStatus: 0,
          unified: 1,
          numstat: 0,
          grep: 0,
          checkAttr: 0,
          mergeBase: 0,
          other: 0,
        });

        const filled = fillDraft(document);
        await writeFile(dataPath, reviewFileBody(filled));
        const validated = await cmdValidate(repo.root, dataPath);
        assert.deepEqual(validated.document, filled);
      });
    },
  );

  itWithGitLog("stubs lockfiles from one covering diff", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-review-lock-"));
    roots.push(root);
    const repo = await createLockfileRepo(join(root, "repo"));
    const dataPath = join(root, "review.json");

    await withGitLog(join(root, "shim"), async (log) => {
      const { document, index } = await cmdReview(repo.root, dataPath, repo.base, repo.head);
      assert.deepEqual(tally(await log.read()), {
        revParse: 2,
        nameOnly: 1,
        nameStatus: 1,
        unified: 1,
        numstat: 1,
        grep: 0,
        checkAttr: 0,
        mergeBase: 0,
        other: 0,
      });
      assert.equal(JSON.stringify(document).includes(LOCKFILE_SECRET), false);
      assert.equal(
        index.hunks.some((hunk) => hunk.path === "package-lock.json"),
        false,
      );
      assert.ok(
        index.skipped.some(
          (item) => item.path === "package-lock.json" && item.reason === "lockfile",
        ),
      );
      assert.ok(
        index.skipped.some(
          (item) => item.path === "apps/web/yarn.lock" && item.reason === "lockfile",
        ),
      );
      assert.ok(index.skipped.some((item) => item.path === "bun.lockb"));
      await assert.rejects(() => cmdValidate(repo.root, dataPath), /draft:/);
      await writeFile(dataPath, reviewFileBody(fillDraft(document)));
      await cmdValidate(repo.root, dataPath);
    });
  });

  itWithGitLog("rejects an unsafe ref before git runs", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-review-unsafe-"));
    roots.push(root);
    const repo = await createExampleRepo(join(root, "repo"));
    const dataPath = join(root, "review.json");

    await withGitLog(join(root, "shim"), async (log) => {
      await assert.rejects(
        () => cmdReview(repo.root, dataPath, "-evil", repo.head),
        /invalid git ref/,
      );
      assert.deepEqual(await log.read(), []);
      await assert.rejects(access(dataPath));
    });
  });

  it("digests one line per file with no patch text", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-digest-"));
    roots.push(root);
    const repo = await createExampleRepo(join(root, "repo"));
    const text = await cmdDigest(repo.root, repo.base, repo.head);
    assert.match(text, /# Digest .* — \d+ files, \d+ hunks/);
    assert.match(text, /src\/app\.test\.ts.*test.*pairs with src\/app\.\*/);
    assert.match(text, /README\.md.*docs/);
    assert.match(text, /src\/helpers\.ts · renamed \+1\/-1 · logic · was src\/util\.ts/);
    assert.match(text, /lib\/keep\.ts · renamed \+0\/-0 · rename · was src\/keep\.ts/);
    assert.match(text, /src\/beta\.copy\.ts · renamed \+0\/-0 · copy · was src\/beta\.ts/);
    assert.equal(text.includes(SECRET_ADD), false);
    const [, read, size, buckets] = text.split("\n");
    assert.match(
      read ?? "",
      /^read: show --batch 1 · \d+ changed lines in \d+ files · \d+ files? skipped$/,
    );
    assert.match(size ?? "", /^size guess: (trivial|small) · /);
    assert.match(
      buckets ?? "",
      /^buckets: Code \+\d+\/-\d+ · Tests \+\d+\/-\d+ · Docs \+\d+\/-\d+ · Mechanical \d+ files?$/,
    );
  });

  it("shows batch 1 with the skipped files, and names the batch count past the end", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-show-batch-"));
    roots.push(root);
    const repo = await createExampleRepo(join(root, "repo"));
    const text = await cmdShow(repo.root, repo.base, repo.head, { kind: "batch", batch: 1 });
    assert.match(text, /^# Batch 1 of 1 · \d+ files · \d+ changed lines\n# Skipped /);
    assert.match(text, /^# {3}assets\/dot\.bin · binary$/m);
    assert.match(text, /^diff --git a\/src\/types\.ts/m);
    assert.match(text, /# Last batch$/);
    await assert.rejects(
      () => cmdShow(repo.root, repo.base, repo.head, { kind: "batch", batch: 2 }),
      /no batch 2: this range has 1 batch \(show --batch 1\)/,
    );
  });

  it("shows one file or hunk patch on demand", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-show-"));
    roots.push(root);
    const repo = await createExampleRepo(join(root, "repo"));
    const patch = await cmdShow(repo.root, repo.base, repo.head, {
      kind: "targets",
      targets: [{ kind: "file", path: "src/types.ts" }],
    });
    assert.match(patch, /string \| number/);
    assert.match(patch, /^diff --git a\/src\/types\.ts/);
    assert.match(patch, /^@@ -\d+(,\d+)? \+\d+(,\d+)? @@/m);
    assert.match(patch, /^1   -export type Id = string;$/m, "a removed line prints its old number");
    assert.match(
      patch,
      /^ {2}1 \+export type Id = string \| number;$/m,
      "an added line its new one",
    );
    await assert.rejects(
      () =>
        cmdShow(repo.root, repo.base, repo.head, {
          kind: "targets",
          targets: [{ kind: "file", path: "nope.ts" }],
        }),
      /no diff for path/,
    );
    await assert.rejects(
      () =>
        cmdShow(repo.root, repo.base, repo.head, {
          kind: "targets",
          targets: [{ kind: "hunk", ref: "bogus" }],
        }),
      /invalid hunk ref|no diff for path/,
    );
    await assert.rejects(
      () =>
        cmdShow(repo.root, repo.base, repo.head, {
          kind: "targets",
          targets: [{ kind: "hunk", ref: "src/" }],
        }),
      /invalid hunk ref: src\//,
    );
    await assert.rejects(
      () =>
        cmdShow(repo.root, repo.base, repo.head, {
          kind: "targets",
          targets: [{ kind: "hunk", ref: "src/types.ts@999+999" }],
        }),
      /no hunk matches: src\/types\.ts@999\+999/,
    );
  });

  it("shows a renamed file as an edit, by its new or its old path", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-show-rename-"));
    roots.push(root);
    const repo = await createExampleRepo(join(root, "repo"));
    const show = (path: string) =>
      cmdShow(repo.root, repo.base, repo.head, {
        kind: "targets",
        targets: [{ kind: "file", path }],
      });
    const patch = await show("src/helpers.ts");
    assert.match(patch, /^rename from src\/util\.ts$/m);
    assert.doesNotMatch(patch, /new file mode/);
    assert.equal(await show("src/util.ts"), patch);
  });

  it("shows multiple files and hunks in caller order", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-show-many-"));
    roots.push(root);
    const repo = await createExampleRepo(join(root, "repo"));
    const index = await cmdIndex(repo.root, repo.base, repo.head);
    const appHunks = index.hunks.filter((hunk) => hunk.path === "src/app.ts");
    assert.equal(appHunks.length, 2);
    const [firstApp, secondApp] = appHunks;
    assert.ok(firstApp && secondApp);
    const firstRef = formatStoredHunkRef(firstApp);
    const secondRef = formatStoredHunkRef(secondApp);

    const twoFiles = await cmdShow(repo.root, repo.base, repo.head, {
      kind: "targets",
      targets: [
        { kind: "file", path: "README.md" },
        { kind: "file", path: "src/types.ts" },
      ],
    });
    const readmeIdx = twoFiles.indexOf("diff --git a/README.md");
    const typesIdx = twoFiles.indexOf("diff --git a/src/types.ts");
    assert.ok(readmeIdx === 0 && typesIdx > readmeIdx);
    assert.match(twoFiles, /Head readme with more detail\./);
    assert.match(twoFiles, /string \| number/);

    const mixed = await cmdShow(repo.root, repo.base, repo.head, {
      kind: "targets",
      targets: [
        { kind: "hunk", ref: secondRef },
        { kind: "file", path: "src/types.ts" },
        { kind: "hunk", ref: firstRef },
      ],
    });
    const endIdx = mixed.indexOf("beta-end");
    const idIdx = mixed.indexOf("string | number");
    const secretIdx = mixed.indexOf(SECRET_ADD);
    assert.ok(endIdx >= 0 && idIdx > endIdx && secretIdx > idIdx);
  });

  itWithGitLog("reuses one path diff when multiple hunks come from the same file", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-show-dedup-"));
    roots.push(root);
    const repo = await createExampleRepo(join(root, "repo"));
    const index = await cmdIndex(repo.root, repo.base, repo.head);
    const appHunks = index.hunks.filter((hunk) => hunk.path === "src/app.ts");
    assert.equal(appHunks.length, 2);
    const [firstApp, secondApp] = appHunks;
    assert.ok(firstApp && secondApp);

    await withGitLog(join(root, "shim"), async (log) => {
      const patch = await cmdShow(repo.root, repo.base, repo.head, {
        kind: "targets",
        targets: [
          { kind: "hunk", ref: formatStoredHunkRef(firstApp) },
          { kind: "file", path: "README.md" },
          { kind: "hunk", ref: formatStoredHunkRef(secondApp) },
        ],
      });
      const counts = tally(await log.read());
      assert.equal(counts.revParse, 2);
      assert.equal(counts.unified, 2);
      assert.ok(patch.includes(SECRET_ADD));
      assert.ok(patch.includes("Head readme with more detail."));
      assert.ok(patch.includes("beta-end"));
    });
  });

  it("isolates rename detection per target when showing a renamed hunk alongside another file", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-show-rename-iso-"));
    roots.push(root);
    await initEmptyRepo(root);
    const sharedBody = Array.from(
      { length: 12 },
      (_, idx) => `export const sharedLine_${idx + 1} = "stable-content-${idx + 1}";`,
    );
    const d1Lines = [
      'export const headerLine = "alpha-original-header";',
      ...sharedBody,
      'export const footerLine = "alpha-original-footer";',
    ];
    const d3Lines = [
      'export const headerLine = "gamma-original-header";',
      ...sharedBody,
      'export const footerLine = "gamma-original-footer";',
    ];
    const a2Lines = [
      'export const headerLine = "alpha-original-header";',
      ...sharedBody,
      'export const footerLine = "gamma-edited-footer";',
    ];
    await writeFile(join(root, "d1.ts"), `${d1Lines.join("\n")}\n`, "utf8");
    await writeFile(join(root, "d3.ts"), `${d3Lines.join("\n")}\n`, "utf8");
    await git(root, ["add", "."]);
    await git(root, ["commit", "-m", "base"]);

    await git(root, ["rm", "d1.ts", "d3.ts"]);
    await writeFile(join(root, "a1.ts"), `${d1Lines.join("\n")}\n`, "utf8");
    await writeFile(join(root, "a2.ts"), `${a2Lines.join("\n")}\n`, "utf8");
    await git(root, ["add", "-A"]);
    await git(root, ["commit", "-m", "head"]);

    const base = (await git(root, ["rev-parse", "HEAD~1"])).trim();
    const head = (await git(root, ["rev-parse", "HEAD"])).trim();
    const index = await cmdIndex(root, base, head);
    const a1Hunk = index.hunks.find((hunk) => hunk.path === "a1.ts");
    const a2Hunk = index.hunks.find((hunk) => hunk.path === "a2.ts" && hunk.oldStart === 1);
    assert.equal(a1Hunk?.oldPath, "d1.ts");
    assert.ok(a2Hunk);
    assert.equal(a2Hunk.oldPath, "d3.ts");

    const patch = await cmdShow(root, base, head, {
      kind: "targets",
      targets: [
        { kind: "hunk", ref: formatStoredHunkRef(a2Hunk) },
        { kind: "file", path: "d1.ts" },
      ],
    });
    assert.match(patch, /rename from d3\.ts/);
    assert.match(patch, /rename to a2\.ts/);
    assert.match(patch, /gamma-original-header/);
    assert.match(patch, /rename from d1\.ts/);
  });

  it("shows a renamed hunk by the ref the draft writes", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-show-rename-"));
    roots.push(root);
    const repo = await createExampleRepo(join(root, "repo"));
    const index = await cmdIndex(repo.root, repo.base, repo.head);
    const renamed = index.hunks.find((hunk) => hunk.path === "src/helpers.ts");
    assert.ok(renamed);
    const ref = formatStoredHunkRef(renamed);
    assert.match(ref, / -> /);
    const patch = await cmdShow(repo.root, repo.base, repo.head, {
      kind: "targets",
      targets: [{ kind: "hunk", ref }],
    });
    assert.match(patch, /rename from src\/util\.ts/);
    assert.match(patch, /"helpers"/);
  });

  it("pregroups a covering draft that validate rejects until stub prose is filled", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-pregroup-"));
    roots.push(root);
    const repo = await createExampleRepo(join(root, "repo"));
    const dataPath = join(root, "review.json");
    const { document } = await cmdPregroup(repo.root, dataPath, repo.base, repo.head);
    const changeGroup = document.groups.find((group) => group.id === "change");
    const mechanicalGroup = document.groups.find((group) => group.id === "mechanical");
    assert.ok(changeGroup);
    assert.ok(mechanicalGroup);
    const changeRefs = changeGroup.hunkRefs.map(formatStoredHunkRef);
    const mechanicalRefs = mechanicalGroup.hunkRefs.map(formatStoredHunkRef);
    assert.ok(changeRefs.includes("src/helpers.ts"), "edited rename routes to change");
    assert.ok(!mechanicalRefs.includes("src/helpers.ts"), "edited rename stays out of mechanical");
    assert.ok(mechanicalRefs.includes("lib/keep.ts"), "pure rename routes to mechanical");
    assert.ok(mechanicalRefs.includes("src/beta.copy.ts"), "pure copy routes to mechanical");
    const { coverage } = await coverReview(repo.root, document);
    assert.equal(coverage.unassigned.length, 0);
    assert.equal(coverage.stale.length, 0);
    await assert.rejects(() => cmdValidate(repo.root, dataPath), /draft:/);
    await writeFile(dataPath, reviewFileBody(fillDraft(document)));
    await cmdValidate(repo.root, dataPath);
  });

  it("covers symlinked, empty, and mode-changed files", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-pregroup-bare-"));
    roots.push(root);
    await initEmptyRepo(root);
    await writeRepoFiles(root, {
      "GUIDE.md": "one\ntwo\nthree\n",
      "run.sh": "echo run\n",
      "pnpm-lock.yaml": "lockfileVersion: 9\n",
    });
    const base = await commitRepo(root, "base");

    // Plumbing, not chmod and symlink: Windows has neither.
    await writeRepoFiles(root, {
      "target.txt": "AGENTS.md",
      "marker.txt": "",
      "pnpm-lock.yaml": "lockfileVersion: 10\n",
    });
    const target = (await git(root, ["hash-object", "-w", "target.txt"])).trim();
    await git(root, ["add", "marker.txt", "pnpm-lock.yaml"]);
    await git(root, ["update-index", "--chmod=+x", "run.sh"]);
    await git(root, ["update-index", "--cacheinfo", `120000,${target},GUIDE.md`]);
    await git(root, ["commit", "-m", "head"]);
    const head = (await git(root, ["rev-parse", "HEAD"])).trim();

    const dataPath = join(root, "review.json");
    const { document, digest } = await cmdPregroup(root, dataPath, base, head, { digest: true });
    assert.ok(digest);
    assert.match(digest, /- GUIDE\.md · modified \+1\/-3/);
    assert.match(digest, /^old mode 100644\nnew mode 100755$/m);
    assert.deepEqual(
      document.groups.flatMap((group) => group.hunkRefs.map(formatStoredHunkRef)).sort(),
      ["GUIDE.md", "marker.txt", "run.sh"],
    );
    await writeFile(dataPath, reviewFileBody(fillDraft(document)));
    await cmdValidate(root, dataPath);

    const patch = await cmdShow(root, base, head, {
      kind: "targets",
      targets: [{ kind: "file", path: "GUIDE.md" }],
    });
    assert.match(patch, /^old mode 100644\nnew mode 120000$/m);
    assert.match(patch, /-one\n2 {3}-two\n3 {3}-three\n {2}1 \+AGENTS\.md\n/);
  });

  it("routes linguist-generated schemas to mechanical and skips them in pregroup --digest", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-pregroup-attr-"));
    roots.push(root);
    await initEmptyRepo(root);
    await mkdir(join(root, "schema"), { recursive: true });
    await writeFile(
      join(root, ".gitattributes"),
      "*.schema.json linguist-generated\nschema/manual.schema.json linguist-generated=false\n",
      "utf8",
    );
    await writeFile(join(root, "schema/generated.schema.json"), '{"v":1}\n', "utf8");
    await writeFile(join(root, "schema/manual.schema.json"), '{"v":1}\n', "utf8");
    await git(root, ["add", "."]);
    await git(root, ["commit", "-m", "base"]);
    const base = (await git(root, ["rev-parse", "HEAD"])).trim();

    await writeFile(join(root, "schema/generated.schema.json"), '{"v":2,"extra":"auto"}\n', "utf8");
    await writeFile(join(root, "schema/manual.schema.json"), '{"v":2,"extra":"hand"}\n', "utf8");
    await git(root, ["add", "."]);
    await git(root, ["commit", "-m", "head"]);
    const head = (await git(root, ["rev-parse", "HEAD"])).trim();

    const dataPath = join(root, "review.json");
    const { document, digest } = await cmdPregroup(root, dataPath, base, head, { digest: true });
    const changeRefs = document.groups
      .find((group) => group.id === "change")
      ?.hunkRefs.map(formatStoredHunkRef);
    const mechanicalRefs = document.groups
      .find((group) => group.id === "mechanical")
      ?.hunkRefs.map(formatStoredHunkRef);
    assert.deepEqual(changeRefs, ["schema/manual.schema.json"]);
    assert.deepEqual(mechanicalRefs, ["schema/generated.schema.json"]);
    assert.ok(digest !== undefined);
    assert.match(digest, /- schema\/generated\.schema\.json · modified \+1\/-1 · generated/);
    assert.match(digest, /- schema\/manual\.schema\.json · modified \+1\/-1 · logic/);
    assert.match(digest, /^# {3}schema\/generated\.schema\.json · generated$/m);
    assert.equal(digest.includes('"extra":"auto"'), false);
    assert.equal(digest.includes('"extra":"hand"'), true);
    await assert.rejects(() => cmdValidate(root, dataPath), /draft:/);
    await writeFile(dataPath, reviewFileBody(fillDraft(document)));
    await cmdValidate(root, dataPath);
  });

  itWithGitLog("pregroups a draft from one diff", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-pregroup-git-"));
    roots.push(root);
    const repo = await createExampleRepo(join(root, "repo"));
    const dataPath = join(root, "review.json");
    await withGitLog(join(root, "shim"), async (log) => {
      await cmdPregroup(repo.root, dataPath, repo.base, repo.head);
      assert.deepEqual(tally(await log.read()), {
        revParse: 2,
        nameOnly: 1,
        nameStatus: 0,
        unified: 1,
        numstat: 0,
        grep: 1,
        checkAttr: 1,
        mergeBase: 0,
        other: 0,
      });
    });
  });

  it("leaves lockfiles out of the draft", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-pregroup-lock-"));
    roots.push(root);
    const repo = await createLockfileRepo(join(root, "repo"));
    const dataPath = join(root, "review.json");
    const { document } = await cmdPregroup(repo.root, dataPath, repo.base, repo.head);
    const refs = document.groups.flatMap((group) => group.hunkRefs.map(formatStoredHunkRef));
    assert.ok(refs.length > 0);
    assert.deepEqual(refs.filter(isLockfilePath), []);
    await assert.rejects(() => cmdValidate(repo.root, dataPath), /draft:/);
    await writeFile(dataPath, reviewFileBody(fillDraft(document)));
    await cmdValidate(repo.root, dataPath);
  });

  itWithGitLog("pregroup --digest inlines batch 1 on a small diff with one readDiff", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-pregroup-digest-small-"));
    roots.push(root);
    const repo = await createExampleRepo(join(root, "repo"));
    const dataPath = join(root, "review.json");

    await withGitLog(join(root, "shim"), async (log) => {
      const result = await cmdPregroup(repo.root, dataPath, repo.base, repo.head, {
        digest: true,
      });
      assert.deepEqual(tally(await log.read()), {
        revParse: 2,
        nameOnly: 1,
        nameStatus: 0,
        unified: 1,
        numstat: 0,
        grep: 1,
        checkAttr: 1,
        mergeBase: 0,
        other: 0,
      });
      assert.ok(result.digest !== undefined);
      assert.match(result.digest, /^# Digest .* — \d+ files, \d+ hunks/m);
      assert.match(
        result.digest,
        /^read: inline · \d+ changed lines in \d+ files · \d+ files? skipped$/m,
      );
      assert.match(result.digest, /^# Batch 1 of 1 · \d+ files · \d+ changed lines$/m);
      assert.match(result.digest, /^diff --git a\/src\/types\.ts/m);
      assert.match(result.digest, /# Last batch$/);
      assert.doesNotMatch(result.digest, /^# Batch files$/m);
      await assert.rejects(() => access(join(root, "review.batches")));
      const { coverage } = await coverReview(repo.root, result.document);
      assert.equal(coverage.unassigned.length, 0);
      assert.equal(coverage.stale.length, 0);
      await assert.rejects(() => cmdValidate(repo.root, dataPath), /draft:/);
      await writeFile(dataPath, reviewFileBody(fillDraft(result.document)));
      await cmdValidate(repo.root, dataPath);
    });
  });

  it("pregroup --digest prints show --batch 1..N without inlining on a multi-batch diff", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-pregroup-digest-multi-"));
    roots.push(root);
    const repo = await createExampleRepo(join(root, "repo"));
    const dataPath = join(root, "review.json");

    const result = await cmdPregroup(repo.root, dataPath, repo.base, repo.head, {
      digest: true,
      budget: 700,
    });
    assert.ok(result.digest !== undefined);
    assert.match(
      result.digest,
      /^read: show --batch 1\.\.[2-9]\d* · \d+ changed lines in \d+ files · \d+ files? skipped$/m,
    );
    assert.doesNotMatch(result.digest, /^# Batch 1 of /m);
    assert.doesNotMatch(result.digest, /^diff --git /m);
    assert.match(result.digest, /^# Batch files$/m);
    const batchFiles = (await readdir(join(root, "review.batches"))).sort();
    assert.ok(batchFiles.length >= 2);
    assert.equal(batchFiles[0], "batch-1.diff");
    const firstBatchText = await readFile(join(root, "review.batches", "batch-1.diff"), "utf8");
    assert.match(firstBatchText, /^# Batch 1 of \d+/);
    const { coverage } = await coverReview(repo.root, result.document);
    assert.equal(coverage.unassigned.length, 0);
    assert.equal(coverage.stale.length, 0);
    await assert.rejects(() => cmdValidate(repo.root, dataPath), /draft:/);
    await writeFile(dataPath, reviewFileBody(fillDraft(result.document)));
    await cmdValidate(repo.root, dataPath);

    // Rerunning on the same dataPath when output fits inline removes stale batch files.
    const inlined = await cmdPregroup(repo.root, dataPath, repo.base, repo.head, {
      digest: true,
    });
    assert.match(inlined.digest ?? "", /^read: inline ·/m);
    await assert.rejects(() => access(join(root, "review.batches")));
  });

  it("pregroup CLI prints digest on stdout only when --digest is passed", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-pregroup-cli-"));
    roots.push(root);
    const repo = await createExampleRepo(join(root, "repo"));
    const plainPath = join(root, "plain.json");
    const digestPath = join(root, "digest.json");

    const capture = async (
      argv: string[],
    ): Promise<{ code: number; stdout: string; stderr: string }> => {
      const prevCwd = process.cwd();
      const prevLog = console.log;
      const prevErr = console.error;
      const out: string[] = [];
      const err: string[] = [];
      console.log = (message?: unknown) => {
        out.push(String(message));
      };
      console.error = (message?: unknown) => {
        err.push(String(message));
      };
      process.chdir(repo.root);
      try {
        const code = await run(argv);
        return { code, stdout: out.join("\n"), stderr: err.join("\n") };
      } finally {
        process.chdir(prevCwd);
        console.log = prevLog;
        console.error = prevErr;
      }
    };

    const plain = await capture([
      "pregroup",
      "--base",
      repo.base,
      "--head",
      repo.head,
      "--data",
      plainPath,
    ]);
    assert.equal(plain.code, 0);
    assert.equal(plain.stdout, plainPath);
    assert.match(plain.stderr, /^wrote draft {2}\d+ groups {2}stub prose/);

    const withDigest = await capture([
      "pregroup",
      "--base",
      repo.base,
      "--head",
      repo.head,
      "--data",
      digestPath,
      "--digest",
    ]);
    assert.equal(withDigest.code, 0);
    assert.match(withDigest.stdout, /^# Digest /);
    assert.match(withDigest.stdout, /^read: inline · /m);
    assert.match(withDigest.stdout, /^# Batch 1 of 1 · /m);
    assert.match(
      withDigest.stderr,
      new RegExp(`wrote draft {2}${digestPath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`),
    );
  });

  it("reports schema, coverage, stale candidates, and draft errors in a single validate pass", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-validate-single-pass-"));
    roots.push(root);
    const repo = await createExampleRepo(join(root, "repo"));
    const dataPath = join(root, "review.json");
    await writeFile(
      dataPath,
      JSON.stringify(
        {
          version: 1,
          source: { baseRef: repo.base, headRef: repo.head },
          size: "huge",
          title: "Untitled",
          summary: "Updates the example repo.",
          groups: [
            {
              id: "app",
              title: "App",
              summary: "   ",
              suggestedOrder: 0,
              hunkRefs: ["src/app.ts@99+99"],
            },
          ],
        },
        null,
        2,
      ),
    );
    await assert.rejects(
      () => cmdValidate(repo.root, dataPath),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.match(error.message, /size must be one of/);
        assert.match(error.message, /coverage: \d+ hunk\(s\) are not referenced/);
        assert.match(
          error.message,
          /src\/app\.ts@99\+99 · live: src\/app\.ts@97\+97, src\/app\.ts@1\+1/,
        );
        assert.match(error.message, /title still has draft placeholder "Untitled"/);
        assert.match(error.message, /group "app" summary is empty/);
        return true;
      },
    );
  });

  it("pregroup fails cleanly on an empty committed diff and reports uncommitted files when dirty", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-pregroup-empty-"));
    roots.push(root);
    const repo = await createExampleRepo(join(root, "repo"));
    const cleanData = join(root, "clean.json");

    await assert.rejects(
      () => cmdPregroup(repo.root, cleanData, repo.head, repo.head),
      /no committed diff in/i,
    );
    await assert.rejects(access(cleanData));

    await writeFile(join(repo.root, "README.md"), "dirty edit\n");
    await writeFile(join(repo.root, "untracked.txt"), "new file\n");
    const dirtyData = join(root, "dirty.json");

    await assert.rejects(
      () => cmdPregroup(repo.root, dirtyData, repo.head, repo.head),
      /no committed diff in .*2 uncommitted files.*commits only/i,
    );
    await assert.rejects(access(dirtyData));
  });

  it("serve prints /#changes when serving a refreshed review and a plain URL otherwise", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-serve-url-"));
    roots.push(root);
    const repo = await createExampleRepo(join(root, "repo"));
    const dataPath = join(root, "review.json");
    await cmdPregroup(repo.root, dataPath, repo.base, "HEAD");

    const mainPath = fileURLToPath(new URL("./main.ts", import.meta.url));
    const readServeUrl = (cwd: string, reviewPath: string): Promise<string> =>
      new Promise((resolveUrl, rejectUrl) => {
        const child = spawn(
          process.execPath,
          [mainPath, "serve", "--data", reviewPath, "--port", "0"],
          {
            cwd,
            stdio: ["ignore", "pipe", "pipe"],
          },
        );
        let stdout = "";
        let stderr = "";
        let settled = false;
        const finish = (fn: () => void) => {
          if (settled) {
            return;
          }
          settled = true;
          clearTimeout(timer);
          if (child.exitCode !== null || child.signalCode !== null) {
            fn();
            return;
          }
          child.once("close", () => fn());
          child.kill("SIGTERM");
        };
        const timer = setTimeout(() => {
          finish(() =>
            rejectUrl(new Error(`serve timed out\nstdout: ${stdout}\nstderr: ${stderr}`)),
          );
        }, 10_000);
        child.stdout.on("data", (chunk: Buffer) => {
          stdout += chunk.toString("utf8");
          const newline = stdout.indexOf("\n");
          if (newline !== -1) {
            finish(() => resolveUrl(stdout.slice(0, newline).trim()));
          }
        });
        child.stderr.on("data", (chunk: Buffer) => {
          stderr += chunk.toString("utf8");
        });
        child.on("error", (error) => finish(() => rejectUrl(error)));
        child.on("exit", (code) => {
          if (!settled) {
            finish(() =>
              rejectUrl(new Error(`serve exited ${code}\nstdout: ${stdout}\nstderr: ${stderr}`)),
            );
          }
        });
      });

    const plainUrl = await readServeUrl(repo.root, dataPath);
    assert.match(plainUrl, /^http:\/\/127\.0\.0\.1:\d+$/);

    await writeFile(join(repo.root, "README.md"), "Refreshed readme.\n");
    await git(repo.root, ["add", "README.md"]);
    await git(repo.root, ["commit", "-m", "follow-up"]);
    const refreshed = await cmdRefresh(repo.root, dataPath, undefined, undefined);
    assert.equal(refreshed.changed, true);

    const refreshedUrl = await readServeUrl(repo.root, dataPath);
    assert.match(refreshedUrl, /^http:\/\/127\.0\.0\.1:\d+\/#changes$/);

    // If the sibling previous file is gone, serve falls back to the plain URL.
    assert.ok(refreshed.document.previous !== undefined);
    await rm(join(root, refreshed.document.previous));
    const missingPreviousUrl = await readServeUrl(repo.root, dataPath);
    assert.match(missingPreviousUrl, /^http:\/\/127\.0\.0\.1:\d+$/);
  });

  it("serve stays up and shows text changes when the previous commit is gone", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-serve-gone-"));
    roots.push(root);
    const repo = await createExampleRepo(join(root, "repo"));
    const dataPath = join(root, "review.json");
    const { document } = await cmdPregroup(repo.root, dataPath, repo.base, "HEAD");
    const goneSha = "1".repeat(40);
    await writeFile(
      join(root, "review.gone.json"),
      reviewFileBody({ ...document, source: { ...document.source, headSha: goneSha } }),
    );
    await writeFile(dataPath, reviewFileBody({ ...document, previous: "review.gone.json" }));

    const mainPath = fileURLToPath(new URL("./main.ts", import.meta.url));
    const child = spawn(process.execPath, [mainPath, "serve", "--data", dataPath, "--port", "0"], {
      cwd: repo.root,
      stdio: ["ignore", "pipe", "inherit"],
    });
    const exited = once(child, "exit");
    try {
      const [chunk] = await once(child.stdout, "data", { signal: AbortSignal.timeout(10_000) });
      const response = await fetch(new URL("/api/review.json", String(chunk).trim()));
      const { changes } = (await response.json()) as ApiReview;
      assert.equal(changes?.since.headSha, goneSha);
      assert.equal(changes.hunks, undefined);
      assert.equal(child.exitCode, null);
    } finally {
      child.kill("SIGTERM");
      await exited;
    }
  });
});

function fillDraft(document: ReviewDocument): ReviewDocument {
  return {
    ...document,
    title: "Example review",
    summary: "Summarizes the changes in the example range.",
    groups: document.groups.map(({ why: _why, ...group }) => ({
      ...group,
      summary: `Covers the ${group.id} group.`,
    })),
  };
}

type GitLog = {
  read: () => Promise<string[][]>;
  clear: () => Promise<void>;
};

async function withGitLog(root: string, fn: (log: GitLog) => Promise<void>): Promise<void> {
  const realGit = execFileSync("which", ["git"], { encoding: "utf8" }).trim();
  const bin = join(root, "bin");
  const logDir = join(root, "logs");
  await mkdir(bin, { recursive: true });
  await mkdir(logDir, { recursive: true });
  // One file per invocation so parallel git calls (e.g. resolveCommitPair) cannot interleave writes.
  await writeFile(
    join(bin, "git"),
    `#!/bin/bash\nout=$(mktemp ${shellQuote(join(logDir, "call.XXXXXX"))})\nprintf '%s\\0' "$@" > "$out"\nexec ${shellQuote(realGit)} "$@"\n`,
  );
  await chmod(join(bin, "git"), 0o755);
  const previousPath = process.env.PATH;
  process.env.PATH = `${bin}${delimiter}${previousPath ?? ""}`;
  try {
    await fn({
      read: async () => {
        const files = (await readdir(logDir)).sort();
        const entries = await Promise.all(
          files.map((name) => readFile(join(logDir, name), "utf8")),
        );
        return entries.map((text) => text.split("\0").filter((arg) => arg.length > 0));
      },
      clear: async () => {
        await rm(logDir, { recursive: true, force: true });
        await mkdir(logDir, { recursive: true });
      },
    });
  } finally {
    if (previousPath === undefined) {
      delete process.env.PATH;
    } else {
      process.env.PATH = previousPath;
    }
  }
}

function gitCommand(argv: string[]): string | undefined {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "-c") {
      i += 1;
      continue;
    }
    if (arg === "--literal-pathspecs") {
      continue;
    }
    return arg;
  }
  return undefined;
}

function tally(calls: string[][]): {
  revParse: number;
  nameOnly: number;
  nameStatus: number;
  unified: number;
  numstat: number;
  grep: number;
  checkAttr: number;
  mergeBase: number;
  other: number;
} {
  const counts = {
    revParse: 0,
    nameOnly: 0,
    nameStatus: 0,
    unified: 0,
    numstat: 0,
    grep: 0,
    checkAttr: 0,
    mergeBase: 0,
    other: 0,
  };
  for (const argv of calls) {
    const command = gitCommand(argv);
    if (command === "rev-parse") {
      counts.revParse += 1;
    } else if (command === "merge-base") {
      counts.mergeBase += 1;
    } else if (command === "diff" && argv.includes("--name-only")) {
      counts.nameOnly += 1;
    } else if (command === "diff" && argv.includes("--name-status")) {
      counts.nameStatus += 1;
    } else if (command === "diff" && argv.includes("--numstat")) {
      counts.numstat += 1;
    } else if (command === "diff") {
      counts.unified += 1;
    } else if (command === "grep") {
      counts.grep += 1;
    } else if (command === "check-attr") {
      counts.checkAttr += 1;
    } else {
      counts.other += 1;
    }
  }
  return counts;
}

function shellQuote(value: string): string {
  return `'${value.replaceAll("'", `'\\''`)}'`;
}
