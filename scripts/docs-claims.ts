import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join, posix } from "node:path";
import * as z from "zod";
import { gitEnv } from "../src/git/exec.ts";

export type Repo = {
  /** Repo-relative paths of tracked files. */
  files: readonly string[];
  exists: (path: string) => boolean;
  /** Git-ignored paths are run output that docs may name before it exists. */
  ignored: (path: string) => boolean;
  /** Line count of a file, or undefined for a directory. */
  lineCount: (path: string) => number | undefined;
  scripts: ReadonlySet<string>;
};

/** pnpm's own commands, which need no package.json script. */
const PNPM_BUILTINS = new Set([
  "add",
  "dlx",
  "exec",
  "i",
  "install",
  "pack",
  "publish",
  "remove",
  "update",
  "why",
]);

/**
 * Generated skill copies, the skill (its examples name other repos' files),
 * eval cases (they quote other repos and older commits), and the vendored
 * writing-for-agents skill.
 */
const SKIPPED = [
  "skills/",
  "skills-next/",
  ".agents/skills/comprehende/",
  ".agents/skills/writing-for-agents/",
  "eval/cases/",
];

export function docPaths(repo: Pick<Repo, "files">): string[] {
  return repo.files.filter(
    (path) => path.endsWith(".md") && !SKIPPED.some((prefix) => path.startsWith(prefix)),
  );
}

/**
 * Claims in our Markdown that git can check: backticked repo paths (with an
 * optional `:line`), relative links, and `pnpm <script>` commands. A word
 * counts as a repo path only when it starts with a tracked top-level
 * directory and a slash, or names a tracked root file.
 */
export function docClaimErrors(path: string, text: string, repo: Repo): string[] {
  const topDirs = new Set(repo.files.filter((f) => f.includes("/")).map((f) => f.split("/")[0]));
  const rootFiles = new Set(repo.files.filter((f) => !f.includes("/")));
  const fence = /^```[^\n]*\n([\s\S]*?)^```/gm;
  const fenced = [...text.matchAll(fence)].map((match) => match[1] ?? "");
  const prose = text.replace(fence, "");
  const inline = [...prose.matchAll(/`([^`\n]+)`/g)].map((match) => match[1] ?? "");
  const errors = new Set<string>();

  for (const word of inline.flatMap((span) => span.split(/\s+/))) {
    const token = word.replace(/^["'(]+|["'),.;]+$/g, "");
    if (/[*?<>{}$[\]@]|\.\.\./.test(token)) {
      continue;
    }
    const [, file = "", start, end = start] = /^(.+?)(?::(\d+)(?:-(\d+))?)?$/.exec(token) ?? [];
    const top = file.split("/")[0] ?? "";
    if (!(file.includes("/") ? topDirs.has(top) : rootFiles.has(file))) {
      continue;
    }
    if (!repo.exists(file.replace(/\/$/, ""))) {
      if (!repo.ignored(file)) {
        errors.add(`${path}: \`${token}\` does not exist`);
      }
      continue;
    }
    if (start === undefined || end === undefined) {
      continue;
    }
    const lines = repo.lineCount(file);
    if (lines === undefined || Number(start) < 1 || Number(end) > lines) {
      errors.add(`${path}: \`${token}\` points past the end of ${file} (${lines ?? 0} lines)`);
    }
  }

  for (const [, target = ""] of prose.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^(?:[a-z]+:|#)/.test(target)) {
      continue;
    }
    const resolved = posix.normalize(posix.join(posix.dirname(path), target.replace(/#.*$/, "")));
    if (!repo.exists(resolved.replace(/\/$/, ""))) {
      errors.add(`${path}: link ${target} does not exist`);
    }
  }

  for (const block of [...fenced, ...inline]) {
    for (const [, script = ""] of block.matchAll(/\bpnpm (?:run )?([a-z][\w:-]*)/g)) {
      if (!PNPM_BUILTINS.has(script) && !repo.scripts.has(script)) {
        errors.add(`${path}: \`pnpm ${script}\` is not a package.json script`);
      }
    }
  }
  return [...errors];
}

export function loadRepo(root: string): Repo {
  const files = execFileSync("git", ["ls-files", "-z"], {
    cwd: root,
    encoding: "utf8",
    env: gitEnv(),
  })
    .split("\0")
    .filter(Boolean);
  const { scripts } = z
    .object({ scripts: z.record(z.string(), z.string()) })
    .parse(JSON.parse(readFileSync(join(root, "package.json"), "utf8")));
  return {
    files,
    exists: (path) => existsSync(join(root, path)),
    ignored: (path) =>
      spawnSync("git", ["check-ignore", "--no-index", path, `${path.replace(/\/$/, "")}/`], {
        cwd: root,
        env: gitEnv(),
        stdio: "ignore",
      }).status === 0,
    lineCount: (path) => {
      const full = join(root, path);
      return statSync(full).isFile()
        ? readFileSync(full, "utf8").replace(/\n$/, "").split("\n").length
        : undefined;
    },
    scripts: new Set(Object.keys(scripts)),
  };
}

export function repoDocErrors(root: string): string[] {
  const repo = loadRepo(root);
  return docPaths(repo).flatMap((path) =>
    docClaimErrors(path, readFileSync(join(root, path), "utf8"), repo),
  );
}
