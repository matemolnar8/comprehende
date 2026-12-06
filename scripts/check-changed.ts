/**
 * `pnpm check:changed [vp check flags]`: for files changed since the merge-base with origin/main,
 * plus untracked files:
 * 1. `vp check` (format, lint) on those files. Flags such as `--fix` go to this step.
 * 2. A type check of the whole project, because a changed export breaks callers in files that
 *    did not change, and a per-file check does not see them.
 * 3. The tests that import a changed module, plus the tests that name a changed non-code file
 *    (a test that reads SKILL.md or a doc imports nothing from it).
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";

const BASE = "origin/main";

function gitLines(args: string[]): string[] {
  return execFileSync("git", args, { encoding: "utf8" }).split("\n").filter(Boolean);
}

function run(args: string[]): boolean {
  const result = spawnSync("vp", args, { stdio: "inherit", shell: process.platform === "win32" });
  return result.status === 0;
}

const mergeBase = gitLines(["merge-base", BASE, "HEAD"])[0];
if (mergeBase === undefined) {
  throw new Error(`No merge-base with ${BASE}. Run git fetch origin main.`);
}
const files = [
  ...new Set([
    ...gitLines(["diff", "--name-only", "--diff-filter=d", mergeBase]),
    ...gitLines(["ls-files", "--others", "--exclude-standard"]),
  ]),
].filter((file) => existsSync(file));

if (files.length === 0) {
  console.log(`No files changed against ${BASE}.`);
} else {
  const isCode = (file: string) => /\.(ts|tsx)$/.test(file);
  // A changed SKILL.md also matches tests that name its directory, such as `skills-next/comprehende`.
  const needles = files
    .filter((file) => !isCode(file))
    .flatMap((file) => (dirname(file) === "." ? [file] : [file, dirname(file)]));
  // `git grep` exits 1 when nothing matches, so read stdout instead of throwing.
  const namingTests = needles.flatMap((needle) =>
    spawnSync("git", ["grep", "-l", "-F", needle, "--", "*.test.ts"], { encoding: "utf8" })
      .stdout.split("\n")
      .filter(Boolean),
  );
  const steps = [
    ["check", "--no-error-on-unmatched-pattern", ...process.argv.slice(2), ...files],
    ["check", "--no-fmt", "--no-lint"],
    [
      "test",
      "related",
      "--run",
      "--passWithNoTests",
      // Absolute paths: Vitest resolves relative ones against the UI root in vite.config.ts.
      ...new Set([...files.filter(isCode), ...namingTests].map((file) => resolve(file))),
    ],
  ];
  // Run every step so one report shows all failures.
  const passed = steps.map(run);
  process.exitCode = passed.every(Boolean) ? 0 : 1;
}
