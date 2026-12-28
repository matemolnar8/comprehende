import { existsSync } from "node:fs";
import {
  cp,
  link,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { git } from "../../src/git/exec.ts";
import { readPackageVersionFromDir } from "../../src/package-root.ts";
import { replaceCliPin } from "../../src/schema/cli-pin.ts";

/**
 * Copy the skill once per run so edits to the source during the run never reach a case.
 * Returns the git tree hash of the copy, before the CLI pin is rewritten. For a clean
 * committed skill it equals `git rev-parse HEAD:<skill dir>`.
 */
export async function snapshotSkill(
  source: string,
  dest: string,
  cliPath: string,
): Promise<string> {
  await cp(source, dest, { recursive: true });
  const tree = await treeHash(dest);
  const skillMd = join(dest, "SKILL.md");
  const original = await readFile(skillMd, "utf8");
  const rewritten = replaceCliPin(original, `node ${cliPath}`);
  if (rewritten === original) {
    throw new Error(`${join(source, "SKILL.md")} has no npx comprehende@ pin to rewrite`);
  }
  await writeFile(skillMd, rewritten);
  return tree;
}

async function treeHash(dir: string): Promise<string> {
  const gitDir = await mkdtemp(join(tmpdir(), "comprehende-skill-tree-"));
  try {
    const opts = ["--git-dir", gitDir, "--work-tree", dir];
    await git(dir, ["init", "--bare", "--quiet", gitDir]);
    await git(dir, [...opts, "add", "--all", "."]);
    return (await git(dir, [...opts, "write-tree"])).trim();
  } finally {
    await rm(gitDir, { recursive: true, force: true });
  }
}

/**
 * Copy the built CLI (`dist/` and `package.json`, which the CLI finds its root by) once per run, so
 * a rebuild during the run never reaches a case in flight.
 */
export async function snapshotCli(
  packageRoot: string,
  dest: string,
): Promise<{ cliPath: string; uiRoot: string; version: string }> {
  await mkdir(dest, { recursive: true });
  await cp(join(packageRoot, "dist"), join(dest, "dist"), { recursive: true });
  await cp(join(packageRoot, "package.json"), join(dest, "package.json"));
  return {
    cliPath: join(dest, "dist/cli/main.js"),
    uiRoot: join(dest, "dist/ui"),
    version: await readPackageVersionFromDir(dest),
  };
}

/**
 * Replace each UI file of an exported site with a hard link to the run's UI snapshot. The UI is most
 * of a site and is the same for every case, so one run stores it once. The links stay valid when
 * the run deletes the snapshot.
 */
export async function shareUiFiles(uiRoot: string, site: string): Promise<void> {
  const entries = await readdir(uiRoot, { recursive: true, withFileTypes: true });
  await Promise.all(
    entries
      .filter((entry) => entry.isFile())
      .map(async (entry) => {
        const source = join(entry.parentPath, entry.name);
        const copy = join(site, relative(uiRoot, source));
        // The export leaves out the highlighter chunks a review does not need.
        if (!existsSync(copy)) return;
        // Link first, so a file system without hard links leaves the site whole.
        const linked = `${copy}.link`;
        await link(source, linked);
        await rename(linked, copy);
      }),
  );
}
