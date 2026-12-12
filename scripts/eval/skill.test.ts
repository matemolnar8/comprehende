import assert from "node:assert/strict";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, describe, it } from "vite-plus/test";
import { git } from "../../src/git/exec.ts";
import { findPackageRoot } from "../../src/package-root.ts";
import { initEmptyRepo } from "../../src/test/init-repo.ts";
import { skillPaths } from "../../src/schema/skill-paths.ts";
import { snapshotCli, snapshotSkill } from "./skill.ts";

const roots: string[] = [];
afterAll(() => {
  for (const root of roots) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe("next skill workflow", () => {
  it("keeps the step-2 batch and the write block, with no forge or schema names", async () => {
    const md = await readFile(join(skillPaths(findPackageRoot()).nextSkill, "SKILL.md"), "utf8");
    assert.match(md, /<<'EOF'\n   <the document>\n   EOF\n   npx comprehende@[\d.]+ validate/);
    assert.doesNotMatch(md, /github|gitlab|bitbucket/i);
    assert.doesNotMatch(md, /review\.schema\.json/);
    const shells = [...md.matchAll(/```sh\n([\s\S]*?)```/g)].map((match) => match[1] ?? "");
    const batch = shells.find(
      (block) => block.includes("rev-parse") && block.includes("pregroup --base"),
    );
    assert.ok(batch);
    assert.match(
      batch,
      /git rev-parse --verify --end-of-options "<base>\^\{commit\}" && git rev-parse --verify --end-of-options "<head>\^\{commit\}" &&/,
    );
    assert.match(batch, /npm view comprehende version/);
    assert.match(
      batch,
      /pregroup --base <base> --head <head> --data "\$REVIEW_DIR\/review\.json" --digest/,
    );
    assert.doesNotMatch(batch, /\bdigest --base/);
    assert.match(md, /read: inline/);
    assert.match(batch, /git log --format=/);
    const powershell = await readFile(
      join(skillPaths(findPackageRoot()).nextSkill, "references/powershell.md"),
      "utf8",
    );
    assert.match(
      powershell,
      /<cli> pregroup --base <base> --head <head> --data "\$REVIEW_DIR\/review\.json" --digest/,
    );
    assert.doesNotMatch(powershell, /\bdigest --base/);
    assert.doesNotMatch(batch, /git diff --stat/);
    assert.doesNotMatch(md, /:\(exclude\)<path>/);
    assert.doesNotMatch(md, /pnpm-lock\.yaml/);
    assert.doesNotMatch(md, /package-lock\.json/);
    assert.doesNotMatch(md, /yarn\.lock/);
    assert.doesNotMatch(md, /Cargo\.lock/);
    assert.doesNotMatch(md, /poetry\.lock/);
    assert.doesNotMatch(md, /go\.sum/);
    assert.match(md, /path@oldStart\+newStart/);
    const example = await readFile(
      join(findPackageRoot(), "skills-next/comprehende/references/example.md"),
      "utf8",
    );
    assert.doesNotMatch(example, /review\.schema\.json/);
    const refresh = await readFile(
      join(skillPaths(findPackageRoot()).nextSkill, "references/refresh.md"),
      "utf8",
    );
    assert.match(refresh, /read: inline/);
    assert.match(refresh, /# End of delta/);
    assert.doesNotMatch(refresh, /resolved state/);
    const refreshShells = [...refresh.matchAll(/```sh\n([\s\S]*?)```/g)].map(
      (match) => match[1] ?? "",
    );
    assert.equal(refreshShells.length, 1, "hosted-export copy and refresh run in one step-1 call");
    assert.match(refreshShells[0] ?? "", /api\/review\.json/);
    assert.match(refreshShells[0] ?? "", /<cli> refresh --data "\$REVIEW_DIR\/review\.json"/);
    assert.doesNotMatch(powershell, /^## Refresh: copy/m);
    assert.match(powershell, /## Refresh step 1[\s\S]*api\/review\.json[\s\S]*<cli> refresh/);
  });
});

describe("eval skill snapshot", () => {
  it("rewrites the pin and records the tree of what it copied", async () => {
    const root = await mkdtemp(join(tmpdir(), "eval-skill-"));
    roots.push(root);
    const repo = join(root, "repo");
    await initEmptyRepo(repo);
    await cp(skillPaths(findPackageRoot()).nextSkill, join(repo, "skill"), { recursive: true });
    await git(repo, ["add", "."]);
    await git(repo, ["commit", "-m", "skill"]);
    const committed = (await git(repo, ["rev-parse", "HEAD:skill"])).trim();

    const clean = await snapshotSkill(
      join(repo, "skill"),
      join(root, "a"),
      "/tmp/dist/cli/main.js",
    );
    assert.equal(clean, committed);
    const md = await readFile(join(root, "a/SKILL.md"), "utf8");
    assert.match(md, /node \/tmp\/dist\/cli\/main\.js/);
    assert.doesNotMatch(md, /npx comprehende@/);

    await writeFile(join(repo, "skill/extra.md"), "uncommitted\n");
    const dirty = await snapshotSkill(
      join(repo, "skill"),
      join(root, "b"),
      "/tmp/dist/cli/main.js",
    );
    assert.notEqual(dirty, committed);
  });
});

describe("eval CLI snapshot", () => {
  it("keeps the built CLI a run started with when dist/ is rebuilt", async () => {
    const root = await mkdtemp(join(tmpdir(), "eval-cli-"));
    roots.push(root);
    const pkg = join(root, "pkg");
    await mkdir(join(pkg, "dist/cli"), { recursive: true });
    await mkdir(join(pkg, "dist/ui"), { recursive: true });
    await writeFile(join(pkg, "dist/cli/main.js"), "old\n");
    await writeFile(join(pkg, "package.json"), '{"name":"comprehende","version":"9.9.9"}\n');

    const cli = await snapshotCli(pkg, join(root, "run/cli"));
    await rm(join(pkg, "dist"), { recursive: true });

    assert.equal(cli.version, "9.9.9");
    assert.equal(await readFile(cli.cliPath, "utf8"), "old\n");
    assert.equal(cli.uiRoot, join(root, "run/cli/dist/ui"));
    assert.equal(findPackageRoot(pathToFileURL(cli.cliPath).href), join(root, "run/cli"));
  });
});
