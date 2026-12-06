/**
 * `pnpm check:changed [vp check flags]`: for files changed since the merge-base with origin/main,
 * plus untracked files:
 * 1. `vp check` (format, lint) on those files. Flags such as `--fix` go to this step.
 * 2. A type check of the whole project, because a changed export breaks callers in files that
 *    did not change, and a per-file check does not see them.
 * 3. The tests that import a changed module, plus the tests that reach a changed non-code file
 *    by naming it or its directory (a test that reads SKILL.md imports nothing from it).
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";

const BASE = "origin/main";

/** Stdout of a git command. `git grep` exits 1 when nothing matches, so only a status above 1 throws. */
function git(args: string[]): string {
  const result = spawnSync("git", args, { encoding: "utf8" });
  if (result.status === null || result.status > 1) {
    throw new Error(`git ${args.join(" ")} failed: ${result.stderr}`);
  }
  return result.stdout;
}

/** `-z` output does not C-quote paths with spaces or non-ASCII characters. */
function gitPaths(args: string[]): string[] {
  return git(args).split("\0").filter(Boolean);
}

function run(args: string[]): boolean {
  const shell = process.platform === "win32";
  // With `shell`, Node joins the arguments unquoted, so cmd.exe would split a path with a space.
  const result = spawnSync("vp", shell ? args.map((arg) => `"${arg}"`) : args, {
    stdio: "inherit",
    shell,
  });
  return result.status === 0;
}

const mergeBase = git(["merge-base", BASE, "HEAD"]).trim();
if (mergeBase === "") {
  throw new Error(`No merge-base with ${BASE}. Run git fetch origin main.`);
}
// Deleted files stay in this list: a test can still read one.
const changed = [
  ...new Set([
    ...gitPaths(["diff", "-z", "--name-only", mergeBase]),
    ...gitPaths(["ls-files", "-z", "--others", "--exclude-standard"]),
  ]),
];
const files = changed.filter((file) => existsSync(file));
const isCode = (file: string) => /\.(ts|tsx)$/.test(file);

// A changed SKILL.md also matches code that names its directory, such as `skills-next/comprehende`.
// A one-word directory such as `docs` matches unrelated code, so only nested directories count.
const needles = changed
  .filter((file) => !isCode(file))
  .flatMap((file) => (dirname(file).includes("/") ? [file, dirname(file)] : [file]));
// A test can reach a file through a path helper, so search all code: a test file is related to
// itself, and a helper brings in the tests that import it. Config files are left out, because
// Vitest reruns the full suite when `related` gets a Vite config.
const naming = needles.flatMap((needle) =>
  gitPaths(["grep", "-z", "-l", "-F", "-e", needle, "--", "*.ts", "*.tsx", ":!*.config.ts"]),
);

const steps = [
  ...(files.length > 0
    ? [["check", "--no-error-on-unmatched-pattern", ...process.argv.slice(2), ...files]]
    : []),
  // The `typecheck` script in package.json.
  ["check", "--no-fmt", "--no-lint"],
  [
    "test",
    "related",
    "--run",
    "--passWithNoTests",
    // Absolute paths: Vitest resolves relative ones against the UI root in vite.config.ts.
    ...new Set([...files.filter(isCode), ...naming].map((file) => resolve(file))),
  ],
];
// Run every step so one report shows all failures.
const passed = steps.map(run);
process.exitCode = passed.every(Boolean) ? 0 : 1;
