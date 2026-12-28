import assert from "node:assert/strict";
import { cp, mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, it } from "vite-plus/test";
import { git } from "../../src/git/exec.ts";
import { findPackageRoot } from "../../src/package-root.ts";
import { initEmptyRepo } from "../../src/test/init-repo.ts";
import { skillPaths } from "../../src/schema/skill-paths.ts";
import { shareUiFiles, snapshotCli, snapshotSkill } from "./skill.ts";
import { tempRoots } from "../../src/test/temp-roots.ts";

const roots = tempRoots();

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

describe("shareUiFiles", () => {
  it("stores the UI once for all sites and keeps them whole when the snapshot goes", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-share-ui-"));
    roots.push(root);
    const ui = join(root, "ui");
    await mkdir(join(ui, "assets"), { recursive: true });
    await writeFile(join(ui, "index.html"), "shell");
    await writeFile(join(ui, "assets/app.js"), "app");
    await writeFile(join(ui, "assets/unused-lang.js"), "lang");
    const sites = [join(root, "a/site"), join(root, "b/site")];
    for (const site of sites) {
      await cp(ui, site, { recursive: true });
      await rm(join(site, "assets/unused-lang.js"));
      await mkdir(join(site, "api"));
      await writeFile(join(site, "api/review.json"), site);
      await shareUiFiles(ui, site);
    }
    for (const file of ["index.html", "assets/app.js"]) {
      const inodes = await Promise.all(
        sites.map(async (site) => (await stat(join(site, file))).ino),
      );
      assert.equal(inodes[0], inodes[1], file);
    }
    await rm(ui, { recursive: true });
    for (const site of sites) {
      assert.equal(await readFile(join(site, "assets/app.js"), "utf8"), "app");
      assert.equal(await readFile(join(site, "api/review.json"), "utf8"), site);
      await assert.rejects(stat(join(site, "assets/unused-lang.js")), /ENOENT/);
    }
  });
});
