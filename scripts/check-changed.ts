/**
 * `pnpm check:changed [vp check flags]`: for files changed since the merge-base with origin/main,
 * plus untracked files:
 * 1. `vp check` (format, lint) on those files. Flags such as `--fix` go to this step.
 * 2. A type check of the whole project, because a changed export breaks callers in files that
 *    did not change, and a per-file check does not see them.
 * 3. The tests that import a changed module, plus the tests that reach a changed non-code file
 *    by naming it or its directory (a test that reads SKILL.md imports nothing from it).
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";

const BASE = "origin/main";

/** Stdout of a git command. `git grep` exits 1 when nothing matches, which is not a failure. */
function git(args: string[]): string {
  const result = spawnSync("git", args, { encoding: "utf8" });
  if (result.status !== 0 && !(args[0] === "grep" && result.status === 1)) {
    throw new Error(`git ${args.join(" ")} failed: ${result.stderr}`);
  }
  return result.stdout;
}

/** `-z` output does not C-quote paths with spaces or non-ASCII characters. */
function gitPaths(args: string[]): string[] {
  return git(args).split("\0").filter(Boolean);
}

function vpArgs(args: string[]): { cmd: string; argv: string[]; shell: boolean } {
  const shell = process.platform === "win32";
  // With `shell`, Node joins the arguments unquoted, so cmd.exe would split a path with a space.
  return { cmd: "vp", argv: shell ? args.map((arg) => `"${arg}"`) : args, shell };
}

function runSync(args: string[]): boolean {
  const { cmd, argv, shell } = vpArgs(args);
  const result = spawnSync(cmd, argv, { stdio: "inherit", shell });
  return result.status === 0;
}

type StepResult = { ok: boolean; chunks: { stream: "stdout" | "stderr"; data: Buffer }[] };

function runBuffered(args: string[]): Promise<StepResult> {
  const { cmd, argv, shell } = vpArgs(args);
  return new Promise((done, reject) => {
    const child = spawn(cmd, argv, { stdio: ["ignore", "pipe", "pipe"], shell });
    const chunks: StepResult["chunks"] = [];
    child.stdout.on("data", (data: Buffer) => chunks.push({ stream: "stdout", data }));
    child.stderr.on("data", (data: Buffer) => chunks.push({ stream: "stderr", data }));
    child.on("error", reject);
    child.on("close", (code) => done({ ok: code === 0, chunks }));
  });
}

async function runParallel(steps: readonly string[][]): Promise<boolean[]> {
  if (steps.length === 0) {
    return [];
  }
  if (steps.length === 1) {
    return [runSync(steps[0]!)];
  }
  const results = await Promise.all(steps.map(runBuffered));
  for (const result of results) {
    for (const chunk of result.chunks) {
      process[chunk.stream].write(chunk.data);
    }
  }
  return results.map((result) => result.ok);
}

const mergeBase = git(["merge-base", BASE, "HEAD"]).trim();
// Deleted files stay in this list: a test can still read one. `--no-renames` keeps a renamed
// file's old path for the same reason.
const changed = [
  ...new Set([
    ...gitPaths(["diff", "-z", "--name-only", "--no-renames", mergeBase]),
    ...gitPaths(["ls-files", "-z", "--others", "--exclude-standard"]),
  ]),
];
const files = changed.filter((file) => existsSync(file));
const isCode = (file: string) => /\.(ts|tsx)$/.test(file);
const affectsTypecheck = (file: string) => /\.(ts|tsx|mts|cts|json)$/.test(file);

// Code can name a changed file by a directory above it, such as `skills-next/comprehende` for
// SKILL.md. One-word directories (`docs`) and bare root filenames (`README.md`) collide with
// synthetic temp repos in tests, so only nested paths go to grep.
function nestedDirs(file: string): string[] {
  const dirs: string[] = [];
  for (let dir = dirname(file); dir.includes("/"); dir = dirname(dir)) dirs.push(dir);
  return dirs;
}
const needles = [
  ...new Set(
    changed
      .filter((file) => !isCode(file) && file.includes("/"))
      .flatMap((file) => [file, ...nestedDirs(file)]),
  ),
];
// A test can reach a file through a path helper, so search all code: a test file is related to
// itself, and a helper brings in the tests that import it. Config files are left out, because
// Vitest reruns the full suite when `related` gets a Vite config.
const naming =
  needles.length === 0
    ? []
    : gitPaths([
        "grep",
        "-z",
        "-l",
        "-F",
        ...needles.flatMap((needle) => ["-e", needle]),
        "--",
        "*.ts",
        "*.tsx",
        ":!*.config.ts",
      ]);

const extraRootTests = [
  ...(changed.some((file) => file === "package.json" || /\.(md|css)$/.test(file))
    ? ["scripts/repo-hygiene.test.ts"]
    : []),
  ...(changed.includes("package.json") ? ["src/schema/skill-sync.test.ts"] : []),
].filter((file) => existsSync(file));

const extraFlags = process.argv.slice(2);
const mutatesFiles = extraFlags.some((flag) => flag === "--fix" || flag === "--fix-dangerously");
const relatedTargets = [
  ...new Set([...files.filter(isCode), ...naming, ...extraRootTests].map((file) => resolve(file))),
];

const fileCheckStep =
  files.length > 0
    ? ["check", "--no-error-on-unmatched-pattern", ...extraFlags, ...files]
    : undefined;
// Whole-project typecheck (`pnpm typecheck`) only needs to run when a TS/JSON file changed,
// or when nothing changed (e.g. running `pnpm check:changed` on a clean branch).
const needsTypecheck = changed.length === 0 || changed.some(affectsTypecheck);
const typecheckStep = needsTypecheck ? ["check", "--no-fmt", "--no-lint"] : undefined;
const relatedTestStep =
  relatedTargets.length > 0
    ? ["test", "related", "--run", "--passWithNoTests", ...relatedTargets]
    : undefined;

const passed: boolean[] = [];
// When mutating (`--fix`), finish formatting/fixing before type-checking and testing in parallel.
// Read-only runs overlap all independent checks and flush output in step order.
if (fileCheckStep !== undefined && mutatesFiles) {
  passed.push(runSync(fileCheckStep));
  const readOnly = [typecheckStep, relatedTestStep].filter(
    (step): step is string[] => step !== undefined,
  );
  passed.push(...(await runParallel(readOnly)));
} else {
  const readOnly = [fileCheckStep, typecheckStep, relatedTestStep].filter(
    (step): step is string[] => step !== undefined,
  );
  passed.push(...(await runParallel(readOnly)));
}
process.exitCode = passed.every(Boolean) ? 0 : 1;
