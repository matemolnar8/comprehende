#!/usr/bin/env node

import { execFile } from "node:child_process";
import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import { git, gitOk } from "../src/git/exec.ts";

const PAGES_BRANCH = "gh-pages";
const DEFAULT_TTL_DAYS = 30;
const PUBLISHED_FILE = "published.json";
const SCAFFOLD_FILES = [".nojekyll", "index.html"];

const PR_FOLDER = /^[1-9][0-9]*$/;
const NAME_FOLDER = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export type PagesDest = { kind: "pr"; pr: number } | { kind: "name"; name: string };

type PublishedMeta = PagesDest & { publishedAt: string };

type PublishPagesOpts = {
  repo: string;
  dir: string;
  dest: PagesDest;
  remote?: string;
  branch?: string;
  now?: Date;
  beforePush?: () => Promise<void>;
};

type PrunePagesOpts = {
  repo: string;
  pr?: number;
  name?: string;
  ttlDays?: number;
  keep?: string[];
  remote?: string;
  branch?: string;
  now?: Date;
  /** Runs before the first push. Tests use it to lose the push. */
  beforePush?: () => Promise<void>;
};

type PagesResult = {
  url?: string;
  removed: PagesDest[];
  pushed: boolean;
};

export type GithubRepo = { owner: string; repo: string };

type PublishResult = PagesResult & {
  /** The gh-pages commit the remote now holds. Its Pages run builds this SHA. */
  commit: string;
  github?: GithubRepo;
};

const PAGES_USAGE = `Usage: pnpm exec vpx scripts/pages-review.ts <command>

Commands:
  publish --dir <export> (--pr <n> | --name <slug>) [--no-wait]
                                                      Copy a static site onto gh-pages, then wait for its Pages deploy
  prune [--pr <n>] [--name <slug>] [--ttl-days <n>] [--keep <slug>]...
                                                      Remove a site and/or sites older than the TTL
  init                                                Create gh-pages with .nojekyll if it is missing

Options:
  --repo <path>     Git work tree (default: cwd)
  --remote <name>   Remote that receives gh-pages (default: origin)
  --branch <name>   Pages branch (default: gh-pages)
  --dir <path>      Folder with index.html
  --pr <n>          Pull request number (dest pr/<n>/)
  --name <slug>     Named site (dest site/<slug>/)
  --ttl-days <n>    Age in days after which a site is removed (default: ${DEFAULT_TTL_DAYS})
  --keep <slug>     Named site the TTL never removes (repeatable)
  --no-wait         Print the URL without waiting for the pages-build-deployment run
`;

export function parsePrNumber(raw: string): number {
  if (!PR_FOLDER.test(raw)) {
    throw new Error(`PR number must be a positive integer, got ${JSON.stringify(raw)}`);
  }
  return Number(raw);
}

export function parseSiteName(raw: string): string {
  if (!NAME_FOLDER.test(raw)) {
    throw new Error(`site name must be a lowercase slug, got ${JSON.stringify(raw)}`);
  }
  return raw;
}

export function parseGithubRepo(remoteUrl: string): GithubRepo | undefined {
  const trimmed = remoteUrl.trim().replace(/\.git$/u, "");
  const https = trimmed.match(/^https?:\/\/(?:[^@/]+@)?github\.com\/([^/]+)\/([^/]+)$/u);
  if (https?.[1] !== undefined && https[2] !== undefined) {
    return { owner: https[1], repo: https[2] };
  }
  const ssh = trimmed.match(/^(?:ssh:\/\/)?git@github\.com:([^/]+)\/([^/]+)$/u);
  if (ssh?.[1] !== undefined && ssh[2] !== undefined) {
    return { owner: ssh[1], repo: ssh[2] };
  }
  return undefined;
}

export function githubPagesUrl(remoteUrl: string, dest: PagesDest): string {
  const parsed = parseGithubRepo(remoteUrl);
  if (parsed === undefined) {
    throw new Error(`origin is not a GitHub remote: ${remoteUrl}`);
  }
  const { owner, repo } = parsed;
  const folder = destFolder(dest);
  if (repo.toLowerCase() === `${owner.toLowerCase()}.github.io`) {
    return `https://${owner}.github.io/${folder}/`;
  }
  return `https://${owner}.github.io/${repo}/${folder}/`;
}

function pagesIndexHtml(sites: PublishedMeta[]): string {
  const items = [...sites].sort(comparePublished);
  const body =
    items.length === 0
      ? "<p>No published sites right now.</p>\n"
      : `<ul>\n${items
          .map((item) => {
            const day = item.publishedAt.slice(0, 10);
            return `      <li><a href="${destHref(item)}">${escapeHtml(destLabel(item))}</a> <time datetime="${escapeHtml(item.publishedAt)}">${escapeHtml(day)}</time></li>`;
          })
          .join("\n")}\n    </ul>\n`;
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Published sites</title>
  </head>
  <body>
    <h1>Published sites</h1>
    <p>A workflow drops sites older than ${DEFAULT_TTL_DAYS} days.</p>
    ${body}  </body>
</html>
`;
}

export async function publishPagesReview(opts: PublishPagesOpts): Promise<PublishResult> {
  const dest = requireDest(opts.dest);
  const indexPath = join(opts.dir, "index.html");
  let index: string;
  try {
    index = await readFile(indexPath, "utf8");
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      throw new Error(`export is missing index.html: ${opts.dir}`, { cause: error });
    }
    throw error;
  }
  if (index === "") {
    throw new Error(`export has an empty index.html: ${opts.dir}`);
  }
  const now = opts.now ?? new Date();
  const meta: PublishedMeta = { ...dest, publishedAt: now.toISOString() };
  const ctx = { ...opts, createIfMissing: true };
  return withPagesWorktree(ctx, async (pagesDir, remoteUrl, identityEnv) => {
    const pages = requirePages(pagesDir);
    const pushed = await applyAndPush(pages, ctx, identityEnv, publishMessage(dest), async () => {
      const folder = destDir(pages, dest);
      await rm(folder, { recursive: true, force: true });
      await mkdir(folder, { recursive: true });
      await cp(opts.dir, folder, { recursive: true });
      await writeFile(join(folder, PUBLISHED_FILE), `${JSON.stringify(meta)}\n`);
      await writeScaffold(pages);
      return [dest];
    });
    return {
      url: pagesUrlOrUndefined(remoteUrl, dest),
      removed: [],
      pushed,
      commit: (await git(pages, ["rev-parse", "HEAD"])).trim(),
      github: parseGithubRepo(remoteUrl),
    };
  });
}

const PAGES_RUN_PATH = "dynamic/pages/pages-build-deployment";

const PagesRunsResponse = z.object({
  workflow_runs: z.array(
    z.object({
      id: z.number(),
      path: z.string(),
      status: z.string().nullable(),
      conclusion: z.string().nullable(),
      run_attempt: z.number(),
      html_url: z.string(),
    }),
  ),
});

type PagesRun = z.infer<typeof PagesRunsResponse>["workflow_runs"][number];

type DeployStatus =
  | { state: "success"; runUrl: string }
  | { state: "failure"; runUrl: string; conclusion: string }
  | { state: "running"; runUrl: string }
  | { state: "missing" };

type WaitDeployOpts = GithubRepo & {
  sha: string;
  gh?: (args: string[]) => Promise<string>;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  pollMs?: number;
  /** Give up when no run for the SHA shows up in this time: Pages is off or never started. */
  appearMs?: number;
  timeoutMs?: number;
};

const execFileAsync = promisify(execFile);

async function runGh(args: string[]): Promise<string> {
  return (await execFileAsync("gh", args, { maxBuffer: 16 * 1024 * 1024 })).stdout;
}

/**
 * Waits for the pages-build-deployment run of `sha`. A run that fails gets one rerun, because
 * the usual failure is "in progress deployment" from an earlier publish that still holds the lock.
 */
export async function waitForPagesDeploy(opts: WaitDeployOpts): Promise<DeployStatus> {
  const gh = opts.gh ?? runGh;
  const sleep = opts.sleep ?? ((ms) => new Promise<void>((done) => setTimeout(done, ms)));
  const now = opts.now ?? Date.now;
  const start = now();
  const appearBy = start + (opts.appearMs ?? 2 * 60_000);
  const deadline = start + (opts.timeoutMs ?? 10 * 60_000);
  const slug = `${opts.owner}/${opts.repo}`;
  let rerunAfterAttempt: number | undefined;
  for (;;) {
    const run = await findPagesRun(gh, slug, opts.sha);
    const fresh = run !== undefined && run.run_attempt > (rerunAfterAttempt ?? 0);
    if (run !== undefined && fresh && run.status === "completed") {
      if (run.conclusion === "success") {
        return { state: "success", runUrl: run.html_url };
      }
      if (rerunAfterAttempt !== undefined) {
        return { state: "failure", runUrl: run.html_url, conclusion: run.conclusion ?? "unknown" };
      }
      await gh(["run", "rerun", String(run.id), "--repo", slug]);
      rerunAfterAttempt = run.run_attempt;
    }
    if (run === undefined && now() >= appearBy) {
      return { state: "missing" };
    }
    if (run !== undefined && now() >= deadline) {
      return { state: "running", runUrl: run.html_url };
    }
    await sleep(opts.pollMs ?? 10_000);
  }
}

async function findPagesRun(
  gh: (args: string[]) => Promise<string>,
  slug: string,
  sha: string,
): Promise<PagesRun | undefined> {
  const raw = await gh(["api", `repos/${slug}/actions/runs?head_sha=${sha}&event=dynamic`]);
  const { workflow_runs } = PagesRunsResponse.parse(JSON.parse(raw));
  return workflow_runs.find((run) => run.path === PAGES_RUN_PATH);
}

function deployStatusLine(status: DeployStatus, sha: string): string {
  switch (status.state) {
    case "success":
      return `deploy success: ${status.runUrl}`;
    case "failure":
      return `deploy ${status.conclusion} after one rerun: ${status.runUrl}`;
    case "running":
      return `deploy still running: ${status.runUrl}`;
    case "missing":
      return `deploy missing: no pages-build-deployment run for ${sha}. Is Pages on for gh-pages?`;
  }
}

export async function prunePagesReviews(opts: PrunePagesOpts): Promise<PagesResult> {
  if (opts.pr === undefined && opts.name === undefined && opts.ttlDays === undefined) {
    throw new Error("prune needs --pr, --name, and/or --ttl-days");
  }
  const now = opts.now ?? new Date();
  const ctx = { ...opts, createIfMissing: false };
  return withPagesWorktree(ctx, async (pages, _remoteUrl, identityEnv) => {
    if (pages === undefined) {
      return { removed: [], pushed: false };
    }
    const removed: PagesDest[] = [];
    const pushed = await applyAndPush(
      pages,
      ctx,
      identityEnv,
      () => pruneMessage(removed),
      async () => {
        removed.length = 0;
        const sites = await listPublished(pages);
        for (const site of sites) {
          if (matchesPrune(site, opts, now)) {
            removed.push(destOf(site));
          }
        }
        if (removed.length === 0) {
          return [];
        }
        for (const dest of removed) {
          await rm(destDir(pages, dest), { recursive: true, force: true });
        }
        await writeScaffold(pages);
        return removed;
      },
    );
    return { removed, pushed };
  });
}

function publishMessage(dest: PagesDest): string {
  return dest.kind === "pr" ? `Publish review for PR #${dest.pr}` : `Publish site ${dest.name}`;
}

function pruneMessage(removed: PagesDest[]): string {
  const dest = removed[0];
  if (removed.length === 1 && dest !== undefined) {
    return dest.kind === "pr"
      ? `Remove Pages review for PR #${dest.pr}`
      : `Remove Pages site ${dest.name}`;
  }
  return `Remove Pages sites ${removed.map(destLabel).join(", ")}`;
}

async function initPagesBranch(opts: {
  repo: string;
  remote?: string;
  branch?: string;
}): Promise<PagesResult> {
  const ctx = { ...opts, createIfMissing: true };
  return withPagesWorktree(ctx, async (pagesDir, _remoteUrl, identityEnv) => {
    const pages = requirePages(pagesDir);
    const pushed = await applyAndPush(
      pages,
      ctx,
      identityEnv,
      "Initialize GitHub Pages",
      async () => {
        await writeScaffold(pages);
        return [];
      },
    );
    return { removed: [], pushed };
  });
}

type PagesCtx = {
  repo: string;
  remote?: string;
  branch?: string;
  createIfMissing: boolean;
  beforePush?: () => Promise<void>;
};

async function withPagesWorktree<T>(
  opts: PagesCtx,
  fn: (pages: string | undefined, remoteUrl: string, identityEnv: NodeJS.ProcessEnv) => Promise<T>,
): Promise<T> {
  const repo = await gitRoot(opts.repo);
  const remote = opts.remote ?? "origin";
  const branch = opts.branch ?? PAGES_BRANCH;
  const remoteUrl = (await git(repo, ["remote", "get-url", remote])).trim();
  const [identityEnv] = await Promise.all([
    resolveGitIdentityEnv(repo),
    git(repo, ["fetch", remote, `${branch}:refs/remotes/${remote}/${branch}`], {
      allowFail: true,
    }),
  ]);
  await git(repo, ["worktree", "prune"]);

  const hasRemoteBranch = await gitOk(repo, [
    "rev-parse",
    "--verify",
    `refs/remotes/${remote}/${branch}`,
  ]);
  if (!hasRemoteBranch && !opts.createIfMissing) {
    return fn(undefined, remoteUrl, identityEnv);
  }

  const pages = await mkdtemp(join(tmpdir(), "comprehende-pages-"));
  try {
    if (hasRemoteBranch) {
      // Detached, because git lets only one worktree hold a branch and publishes can run at once.
      // No checkout, because the branch holds every published site: hundreds of MB.
      const ref = `refs/remotes/${remote}/${branch}`;
      await git(repo, ["worktree", "add", "--detach", "--no-checkout", pages, ref]);
      await loadListing(pages, ref);
    } else {
      await git(repo, ["worktree", "add", "--orphan", "-b", branch, pages]);
    }
    return await fn(pages, remoteUrl, identityEnv);
  } finally {
    await git(repo, ["worktree", "remove", "--force", pages], { allowFail: true });
    await git(repo, ["worktree", "prune"], { allowFail: true });
    rmSync(pages, { recursive: true, force: true });
  }
}

/**
 * Point the index at `ref` and leave only each site's `published.json` on disk, for the listing.
 * The other files stay in the index alone, so `stage` must name what changed: `git add -A` would
 * delete the rest.
 */
async function loadListing(pages: string, ref: string): Promise<void> {
  // A lost push leaves the sites and the listing of the last try, and the new `ref` may differ.
  await Promise.all(
    ["pr", "site", ...SCAFFOLD_FILES].map((path) =>
      rm(join(pages, path), { recursive: true, force: true }),
    ),
  );
  await git(pages, ["reset", "--quiet", ref]);
  const listed = await git(pages, ["ls-files", "-z", "--", `:(glob)*/*/${PUBLISHED_FILE}`]);
  const files = listed.split("\0").filter(Boolean);
  if (files.length > 0) {
    await git(pages, ["checkout-index", "--force", "--", ...files]);
  }
}

/** Stage the sites that changed, and the scaffold if it was written. A site with no folder is removed. */
async function stage(pages: string, changed: readonly PagesDest[]): Promise<void> {
  for (const dest of changed) {
    await git(pages, ["rm", "-r", "--cached", "--quiet", "--ignore-unmatch", destFolder(dest)]);
  }
  const written = [...changed.map(destFolder), ...SCAFFOLD_FILES].filter((path) =>
    existsSync(join(pages, path)),
  );
  if (written.length > 0) {
    await git(pages, ["add", "--", ...written]);
  }
}

async function writeScaffold(pages: string): Promise<void> {
  await writeFile(join(pages, ".nojekyll"), "");
  const sites = await listPublished(pages);
  await writeFile(join(pages, "index.html"), pagesIndexHtml(sites));
}

async function listPublished(pages: string): Promise<PublishedMeta[]> {
  const sites: PublishedMeta[] = [];
  await collectPublished(sites, join(pages, "pr"), (name) =>
    PR_FOLDER.test(name) ? { kind: "pr", pr: Number(name) } : undefined,
  );
  await collectPublished(sites, join(pages, "site"), (name) =>
    NAME_FOLDER.test(name) ? { kind: "name", name } : undefined,
  );
  return sites;
}

async function collectPublished(
  sites: PublishedMeta[],
  root: string,
  destFromName: (name: string) => PagesDest | undefined,
): Promise<void> {
  const entries = await readdir(root, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    if (!entry.isDirectory()) {
      continue;
    }
    const dest = destFromName(entry.name);
    if (dest === undefined) {
      continue;
    }
    const raw = await readFile(join(root, entry.name, PUBLISHED_FILE), "utf8");
    sites.push(parsePublished(raw, dest));
  }
}

function parsePublished(raw: string, dest: PagesDest): PublishedMeta {
  if (raw.trim() === "") {
    return { ...dest, publishedAt: "1970-01-01T00:00:00.000Z" };
  }
  const parsed: unknown = JSON.parse(raw);
  if (!isRecord(parsed) || typeof parsed.publishedAt !== "string" || parsed.publishedAt === "") {
    return { ...dest, publishedAt: "1970-01-01T00:00:00.000Z" };
  }
  return { ...dest, publishedAt: parsed.publishedAt };
}

function matchesPrune(site: PublishedMeta, opts: PrunePagesOpts, now: Date): boolean {
  if (opts.pr !== undefined && site.kind === "pr" && site.pr === opts.pr) {
    return true;
  }
  if (opts.name !== undefined && site.kind === "name" && site.name === opts.name) {
    return true;
  }
  if (site.kind === "name" && opts.keep?.includes(site.name)) {
    return false;
  }
  return opts.ttlDays !== undefined && ageDays(site.publishedAt, now) >= opts.ttlDays;
}

/** `apply` edits the work tree and returns the sites it changed. It runs again after a lost push. */
async function applyAndPush(
  pages: string,
  opts: PagesCtx,
  identityEnv: NodeJS.ProcessEnv,
  message: string | (() => string),
  apply: () => Promise<readonly PagesDest[]>,
): Promise<boolean> {
  const remote = opts.remote ?? "origin";
  const branch = opts.branch ?? PAGES_BRANCH;
  let lastError: unknown;
  for (let attempt = 0; attempt < 5; attempt++) {
    if (attempt > 0) {
      await git(pages, ["fetch", remote, `${branch}:refs/remotes/${remote}/${branch}`], {
        allowFail: true,
      });
      const hasRemote = await gitOk(pages, [
        "rev-parse",
        "--verify",
        `refs/remotes/${remote}/${branch}`,
      ]);
      if (!hasRemote) {
        break;
      }
      await loadListing(pages, `refs/remotes/${remote}/${branch}`);
    }
    await stage(pages, await apply());
    const staged = (await git(pages, ["diff", "--cached", "--name-only"])).trim();
    if (staged === "") {
      return attempt > 0;
    }
    const commitMessage = typeof message === "function" ? message() : message;
    // Not `git config`: a worktree shares the config of its repo, and publishes can run at once.
    await git(pages, ["-c", "commit.gpgsign=false", "commit", "-m", commitMessage], {
      env: identityEnv,
    });
    try {
      if (attempt === 0 && opts.beforePush !== undefined) {
        await opts.beforePush();
      }
      await git(pages, ["push", remote, `HEAD:${branch}`]);
      return true;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("git push to gh-pages failed");
}

async function gitRoot(cwd: string): Promise<string> {
  return (await git(cwd, ["rev-parse", "--show-toplevel"])).trim();
}

async function resolveGitIdentityEnv(cwd: string): Promise<NodeJS.ProcessEnv> {
  const [name, email] = await Promise.all([
    git(cwd, ["config", "--get", "user.name"], { allowFail: true }),
    git(cwd, ["config", "--get", "user.email"], { allowFail: true }),
  ]);
  const resolvedName = name.trim() || "comprehende-pages";
  const resolvedEmail = email.trim() || "pages@comprehende.local";
  return {
    GIT_AUTHOR_NAME: process.env.GIT_AUTHOR_NAME ?? resolvedName,
    GIT_AUTHOR_EMAIL: process.env.GIT_AUTHOR_EMAIL ?? resolvedEmail,
    GIT_COMMITTER_NAME: process.env.GIT_COMMITTER_NAME ?? resolvedName,
    GIT_COMMITTER_EMAIL: process.env.GIT_COMMITTER_EMAIL ?? resolvedEmail,
  };
}

function ageDays(publishedAt: string, now: Date): number {
  const then = Date.parse(publishedAt);
  if (!Number.isFinite(then)) {
    return Number.POSITIVE_INFINITY;
  }
  return (now.getTime() - then) / (24 * 60 * 60 * 1000);
}

function pagesUrlOrUndefined(remoteUrl: string, dest: PagesDest): string | undefined {
  try {
    return githubPagesUrl(remoteUrl, dest);
  } catch {
    return undefined;
  }
}

function requireDest(dest: PagesDest): PagesDest {
  if (dest.kind === "pr") {
    if (!Number.isInteger(dest.pr) || dest.pr < 1) {
      throw new Error(`PR number must be a positive integer, got ${JSON.stringify(dest.pr)}`);
    }
    return dest;
  }
  return { kind: "name", name: parseSiteName(dest.name) };
}

function destOf(site: PublishedMeta): PagesDest {
  return site.kind === "pr" ? { kind: "pr", pr: site.pr } : { kind: "name", name: site.name };
}

function destFolder(dest: PagesDest): string {
  return dest.kind === "pr" ? `pr/${dest.pr}` : `site/${dest.name}`;
}

function destDir(pages: string, dest: PagesDest): string {
  return dest.kind === "pr" ? join(pages, "pr", String(dest.pr)) : join(pages, "site", dest.name);
}

function destHref(dest: PagesDest): string {
  return `./${destFolder(dest)}/`;
}

function destLabel(dest: PagesDest): string {
  return dest.kind === "pr" ? `PR #${dest.pr}` : dest.name;
}

function comparePublished(a: PublishedMeta, b: PublishedMeta): number {
  const byTime = b.publishedAt.localeCompare(a.publishedAt);
  if (byTime !== 0) {
    return byTime;
  }
  if (a.kind === "pr" && b.kind === "pr") {
    return b.pr - a.pr;
  }
  if (a.kind === "pr") {
    return -1;
  }
  if (b.kind === "pr") {
    return 1;
  }
  return a.name.localeCompare(b.name);
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requirePages(pages: string | undefined): string {
  if (pages === undefined) {
    throw new Error("gh-pages work tree is missing");
  }
  return pages;
}

export async function runPagesReview(argv: string[]): Promise<number> {
  const args = argv[0] === "--" ? argv.slice(1) : [...argv];
  if (args.length === 0 || args.includes("-h") || args.includes("--help")) {
    console.log(PAGES_USAGE);
    return 0;
  }
  const command = args[0];
  const flags = parseFlags(args.slice(1));
  const repo = flags.repo ?? process.cwd();
  try {
    if (command === "publish") {
      const dest = publishDest(flags);
      if (flags.dir === undefined || dest === undefined) {
        console.error("publish needs --dir and exactly one of --pr or --name\n");
        console.error(PAGES_USAGE);
        return 1;
      }
      const result = await publishPagesReview({
        repo,
        dir: flags.dir,
        dest,
        remote: flags.remote,
        branch: flags.branch,
      });
      if (result.url !== undefined) {
        console.log(result.url);
      }
      if (flags.noWait || result.github === undefined) {
        return 0;
      }
      console.error(`waiting for pages-build-deployment of ${result.commit}`);
      const status = await waitForPagesDeploy({ ...result.github, sha: result.commit });
      console.log(deployStatusLine(status, result.commit));
      return status.state === "success" ? 0 : 1;
    }
    if (command === "prune") {
      const ttlDays = flags.ttlDays === undefined ? undefined : Number(flags.ttlDays);
      if (flags.ttlDays !== undefined && (!Number.isFinite(ttlDays) || (ttlDays ?? 0) < 0)) {
        console.error("--ttl-days must be a non-negative number");
        return 1;
      }
      if (flags.pr === undefined && flags.name === undefined && flags.ttlDays === undefined) {
        console.error("prune needs --pr, --name, and/or --ttl-days\n");
        console.error(PAGES_USAGE);
        return 1;
      }
      const result = await prunePagesReviews({
        repo,
        pr: flags.pr === undefined ? undefined : parsePrNumber(flags.pr),
        name: flags.name === undefined ? undefined : parseSiteName(flags.name),
        ttlDays,
        keep: flags.keep.map(parseSiteName),
        remote: flags.remote,
        branch: flags.branch,
      });
      if (result.removed.length === 0) {
        console.log("nothing to prune");
      } else {
        console.log(`removed ${result.removed.map(destLabel).join(", ")}`);
      }
      return 0;
    }
    if (command === "init") {
      await initPagesBranch({ repo, remote: flags.remote, branch: flags.branch });
      return 0;
    }
    console.error(`Unknown command: ${command}\n`);
    console.error(PAGES_USAGE);
    return 1;
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    return 1;
  }
}

type Flags = {
  repo?: string;
  remote?: string;
  branch?: string;
  dir?: string;
  pr?: string;
  name?: string;
  ttlDays?: string;
  keep: string[];
  noWait: boolean;
};

function publishDest(flags: Flags): PagesDest | undefined {
  if (flags.pr !== undefined && flags.name !== undefined) {
    return undefined;
  }
  if (flags.pr !== undefined) {
    return { kind: "pr", pr: parsePrNumber(flags.pr) };
  }
  if (flags.name !== undefined) {
    return { kind: "name", name: parseSiteName(flags.name) };
  }
  return undefined;
}

function parseFlags(args: string[]): Flags {
  const flags: Flags = { keep: [], noWait: false };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const next = args[i + 1];
    if (arg === "--repo" && next !== undefined) {
      flags.repo = next;
      i++;
      continue;
    }
    if (arg === "--remote" && next !== undefined) {
      flags.remote = next;
      i++;
      continue;
    }
    if (arg === "--branch" && next !== undefined) {
      flags.branch = next;
      i++;
      continue;
    }
    if (arg === "--dir" && next !== undefined) {
      flags.dir = next;
      i++;
      continue;
    }
    if (arg === "--pr" && next !== undefined) {
      flags.pr = next;
      i++;
      continue;
    }
    if (arg === "--name" && next !== undefined) {
      flags.name = next;
      i++;
      continue;
    }
    if (arg === "--ttl-days" && next !== undefined) {
      flags.ttlDays = next;
      i++;
      continue;
    }
    if (arg === "--no-wait") {
      flags.noWait = true;
      continue;
    }
    if (arg === "--keep" && next !== undefined) {
      flags.keep.push(next);
      i++;
      continue;
    }
    throw new Error(`Unknown option: ${arg}`);
  }
  return flags;
}

if (import.meta.main) {
  process.exitCode = await runPagesReview(process.argv.slice(2));
}
