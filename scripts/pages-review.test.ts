import assert from "node:assert/strict";
import {
  chmod,
  lstat,
  mkdtemp,
  mkdir,
  readFile,
  readlink,
  symlink,
  writeFile,
} from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { describe, it } from "vite-plus/test";
import { git } from "../src/git/exec.ts";
import { initEmptyRepo } from "../src/test/init-repo.ts";
import {
  githubPagesUrl,
  parseGithubRepo,
  parsePrNumber,
  parseSiteName,
  prunePagesReviews,
  publishPagesReview,
  runPagesReview,
  waitForPagesDeploy,
  type PagesDest,
} from "./pages-review.ts";
import { tempRoots } from "../src/test/temp-roots.ts";

const roots = tempRoots();

const pr = (n: number): PagesDest => ({ kind: "pr", pr: n });
const named = (name: string): PagesDest => ({ kind: "name", name });

describe("pages-review urls", () => {
  it("parses GitHub remotes and builds project Pages URLs", () => {
    assert.deepEqual(parseGithubRepo("https://github.com/matemolnar8/comprehende.git"), {
      owner: "matemolnar8",
      repo: "comprehende",
    });
    assert.deepEqual(
      parseGithubRepo("https://x-access-token:tok@github.com/matemolnar8/comprehende"),
      {
        owner: "matemolnar8",
        repo: "comprehende",
      },
    );
    assert.deepEqual(parseGithubRepo("git@github.com:matemolnar8/comprehende.git"), {
      owner: "matemolnar8",
      repo: "comprehende",
    });
    assert.equal(
      githubPagesUrl("https://github.com/matemolnar8/comprehende.git", pr(12)),
      "https://matemolnar8.github.io/comprehende/pr/12/",
    );
    assert.equal(
      githubPagesUrl("https://github.com/matemolnar8/comprehende.git", named("demo")),
      "https://matemolnar8.github.io/comprehende/site/demo/",
    );
    assert.equal(
      githubPagesUrl("git@github.com:alice/alice.github.io.git", pr(3)),
      "https://alice.github.io/pr/3/",
    );
    assert.equal(
      githubPagesUrl("git@github.com:alice/alice.github.io.git", named("preview")),
      "https://alice.github.io/site/preview/",
    );
  });

  it("rejects junk dests", () => {
    assert.equal(parsePrNumber("12"), 12);
    assert.throws(() => parsePrNumber("0"));
    assert.throws(() => parsePrNumber("../etc"));
    assert.throws(() => parsePrNumber("12abc"));
    assert.equal(parseSiteName("demo"), "demo");
    assert.equal(parseSiteName("a"), "a");
    assert.equal(parseSiteName("my-preview"), "my-preview");
    assert.throws(() => parseSiteName("Demo"));
    assert.throws(() => parseSiteName("../etc"));
    assert.throws(() => parseSiteName("has_underscore"));
    assert.throws(() => parseSiteName(""));
  });
});

describe("pages-review publish and prune", () => {
  it("publishes to pr/<n>/, keeps sibling reviews, then prunes by pull request and by TTL", async () => {
    const ctx = await setupRemoteRepo();
    const siteA = await writeExport(ctx.root, "site-a", "alpha");
    const siteB = await writeExport(ctx.root, "site-b", "beta");
    const t0 = new Date("2026-08-01T00:00:00.000Z");
    const t1 = new Date("2026-09-01T00:00:00.000Z");
    const now = new Date("2026-09-12T00:00:00.000Z");

    const publishedA = await publishPagesReview({
      repo: ctx.repo,
      dir: siteA,
      dest: pr(12),
      now: t0,
    });
    assert.equal(publishedA.pushed, true);

    const publishedB = await publishPagesReview({
      repo: ctx.repo,
      dir: siteB,
      dest: pr(13),
      now: t1,
    });
    assert.equal(publishedB.pushed, true);

    let pages = await checkoutPages(ctx);
    assert.equal(existsSync(join(pages, ".nojekyll")), true);
    assert.equal(await readFile(join(pages, "pr/12/index.html"), "utf8"), "<p>alpha</p>\n");
    assert.equal(await readFile(join(pages, "pr/13/index.html"), "utf8"), "<p>beta</p>\n");
    const listing = await readFile(join(pages, "index.html"), "utf8");
    assert.match(listing, /PR #13/);
    assert.match(listing, /PR #12/);
    assert.equal(existsSync(join(pages, "pr/12/published.json")), true);

    const closed = await prunePagesReviews({ repo: ctx.repo, pr: 12 });
    assert.deepEqual(closed.removed, [pr(12)]);

    pages = await checkoutPages(ctx);
    assert.equal(existsSync(join(pages, "pr/12")), false);
    assert.equal(existsSync(join(pages, "pr/13/index.html")), true);
    assert.doesNotMatch(await readFile(join(pages, "index.html"), "utf8"), /PR #12/);

    const expired = await prunePagesReviews({ repo: ctx.repo, ttlDays: 30, now });
    assert.deepEqual(expired.removed, []);

    const later = await prunePagesReviews({
      repo: ctx.repo,
      ttlDays: 10,
      now: new Date("2026-09-20T00:00:00.000Z"),
    });
    assert.deepEqual(later.removed, [pr(13)]);

    pages = await checkoutPages(ctx);
    assert.equal(existsSync(join(pages, "pr/13")), false);
    assert.match(await readFile(join(pages, "index.html"), "utf8"), /No published sites right now/);
  });

  it("publishes named sites under site/<slug>/ and leaves them when a pull request is pruned", async () => {
    const ctx = await setupRemoteRepo();
    const t0 = new Date("2026-08-01T00:00:00.000Z");
    await publishPagesReview({
      repo: ctx.repo,
      dir: await writeExport(ctx.root, "named", "named"),
      dest: named("demo"),
      now: t0,
    });
    await publishPagesReview({
      repo: ctx.repo,
      dir: await writeExport(ctx.root, "pr-site", "pr"),
      dest: pr(8),
      now: t0,
    });

    let pages = await checkoutPages(ctx);
    assert.equal(await readFile(join(pages, "site/demo/index.html"), "utf8"), "<p>named</p>\n");
    const listing = await readFile(join(pages, "index.html"), "utf8");
    assert.match(listing, /site\/demo/);
    assert.match(listing, />demo</);
    assert.match(listing, /PR #8/);

    const closed = await prunePagesReviews({ repo: ctx.repo, pr: 8 });
    assert.deepEqual(closed.removed, [pr(8)]);
    pages = await checkoutPages(ctx);
    assert.equal(existsSync(join(pages, "pr/8")), false);
    assert.equal(existsSync(join(pages, "site/demo/index.html")), true);

    const byName = await prunePagesReviews({ repo: ctx.repo, name: "demo" });
    assert.deepEqual(byName.removed, [named("demo")]);
    pages = await checkoutPages(ctx);
    assert.equal(existsSync(join(pages, "site/demo")), false);
  });

  it("keeps named sites listed in keep on TTL", async () => {
    const ctx = await setupRemoteRepo();
    const old = new Date("2026-08-01T00:00:00.000Z");
    const dir = await writeExport(ctx.root, "old", "old");
    await publishPagesReview({ repo: ctx.repo, dir, dest: named("stale"), now: old });
    await publishPagesReview({ repo: ctx.repo, dir, dest: named("pinned"), now: old });
    const expired = await prunePagesReviews({
      repo: ctx.repo,
      ttlDays: 10,
      keep: ["pinned"],
      now: new Date("2026-09-20T00:00:00.000Z"),
    });
    assert.deepEqual(expired.removed, [named("stale")]);
    const pages = await checkoutPages(ctx);
    assert.equal(existsSync(join(pages, "site/pinned/index.html")), true);
  });

  it("replaces an existing folder on republish and removes stale v1 files", async () => {
    const ctx = await setupRemoteRepo();
    const first = await writeExport(ctx.root, "v1", "one");
    await writeFile(join(first, "stale.txt"), "remove me\n");
    const second = await writeExport(ctx.root, "v2", "two");
    await publishPagesReview({ repo: ctx.repo, dir: first, dest: pr(4) });
    await publishPagesReview({ repo: ctx.repo, dir: second, dest: pr(4) });
    await publishPagesReview({ repo: ctx.repo, dir: first, dest: named("demo") });
    await publishPagesReview({ repo: ctx.repo, dir: second, dest: named("demo") });
    const pages = await checkoutPages(ctx);
    assert.equal(await readFile(join(pages, "pr/4/index.html"), "utf8"), "<p>two</p>\n");
    assert.equal(existsSync(join(pages, "pr/4/stale.txt")), false);
    assert.equal(await readFile(join(pages, "site/demo/index.html"), "utf8"), "<p>two</p>\n");
    assert.equal(existsSync(join(pages, "site/demo/stale.txt")), false);
  });

  it("resolves a relative --dir from cwd, skips source .gitattributes filters, handles special paths/modes/symlinks, and coexists with a gh-pages worktree", async () => {
    // Place the repo deeper than process.cwd() so `relative(process.cwd(), site)` cannot
    // accidentally climb to `/` and resolve to the same path when run with cwd = repo.
    const ctx = await setupRemoteRepo("a/b/c/d/e/f/g/h/repo");
    // Simulate a repo with `* text=auto eol=lf`.
    await writeFile(join(ctx.repo, ".gitattributes"), "* text=auto eol=lf\n");

    const site = await writeExport(ctx.root, "out", "real");
    await writeFile(join(site, "index.html"), "<p>crlf</p>\r\n");
    await mkdir(join(site, "sp ace"), { recursive: true });
    await writeFile(join(site, "sp ace/é.txt"), "accented\n");
    if (process.platform !== "win32") {
      await writeFile(join(site, "run.sh"), "#!/bin/sh\necho hi\n");
      await chmod(join(site, "run.sh"), 0o755);
      await symlink("index.html", join(site, "link.html"));
    }

    // Publish using a relative path from process.cwd() (which differs from ctx.repo).
    const relSite = relative(process.cwd(), site);
    await publishPagesReview({ repo: ctx.repo, dir: relSite, dest: pr(21) });

    // Check out gh-pages in a linked worktree on the same repo, then publish again (no collision).
    await git(ctx.repo, ["fetch", "origin", "gh-pages:refs/heads/gh-pages"]);
    const existingWorktree = join(ctx.root, "gh-pages-wt");
    await git(ctx.repo, ["worktree", "add", existingWorktree, "gh-pages"]);
    try {
      await publishPagesReview({ repo: ctx.repo, dir: relSite, dest: pr(22) });
    } finally {
      await git(ctx.repo, ["worktree", "remove", "--force", existingWorktree]);
    }

    const pages = await checkoutPages(ctx);
    assert.equal(await readFile(join(pages, "pr/21/index.html"), "utf8"), "<p>crlf</p>\r\n");
    assert.equal(await readFile(join(pages, "pr/21/sp ace/é.txt"), "utf8"), "accented\n");
    assert.equal(await readFile(join(pages, "pr/22/index.html"), "utf8"), "<p>crlf</p>\r\n");
    if (process.platform !== "win32") {
      assert.equal(((await lstat(join(pages, "pr/21/run.sh"))).mode & 0o111) !== 0, true);
      assert.equal((await lstat(join(pages, "pr/21/link.html"))).isSymbolicLink(), true);
      assert.equal(await readlink(join(pages, "pr/21/link.html")), "index.html");
    }
  });

  it("prunes nothing when gh-pages is missing", async () => {
    const ctx = await setupRemoteRepo();
    const result = await prunePagesReviews({ repo: ctx.repo, pr: 1, ttlDays: 30 });
    assert.deepEqual(result, { removed: [], pushed: false });
  });

  it("replays onto gh-pages when another publish rewrites the listing", async () => {
    const ctx = await setupRemoteRepo();
    await publishPagesReview({
      repo: ctx.repo,
      dir: await writeExport(ctx.root, "a", "a"),
      dest: pr(12),
    });
    const competitor = await cloneCompetitor(ctx);
    const siteB = await writeExport(ctx.root, "b", "b");
    const siteC = await writeExport(ctx.root, "c", "c");
    await publishPagesReview({
      repo: ctx.repo,
      dir: siteB,
      dest: named("demo"),
      beforePush: async () => {
        await publishPagesReview({ repo: competitor, dir: siteC, dest: pr(99) });
      },
    });
    const pages = await checkoutPages(ctx);
    assert.equal(existsSync(join(pages, "pr/12/index.html")), true);
    assert.equal(existsSync(join(pages, "site/demo/index.html")), true);
    assert.equal(existsSync(join(pages, "pr/99/index.html")), true);
    const listing = await readFile(join(pages, "index.html"), "utf8");
    assert.match(listing, /PR #12/);
    assert.match(listing, /site\/demo/);
    assert.match(listing, /PR #99/);
  });

  it("publishes and prunes through the CLI", async () => {
    const ctx = await setupRemoteRepo();
    const site = await writeExport(ctx.root, "cli", "cli");
    assert.equal(
      await runPagesReview(["publish", "--repo", ctx.repo, "--dir", site, "--pr", "9"]),
      0,
    );
    assert.equal(
      await runPagesReview(["publish", "--repo", ctx.repo, "--dir", site, "--name", "demo"]),
      0,
    );
    let pages = await checkoutPages(ctx);
    assert.equal(existsSync(join(pages, "pr/9/index.html")), true);
    assert.equal(existsSync(join(pages, "site/demo/index.html")), true);
    assert.equal(await runPagesReview(["prune", "--repo", ctx.repo, "--pr", "9"]), 0);
    assert.equal(await runPagesReview(["prune", "--repo", ctx.repo, "--name", "demo"]), 0);
    pages = await checkoutPages(ctx);
    assert.equal(existsSync(join(pages, "pr/9")), false);
    assert.equal(existsSync(join(pages, "site/demo")), false);
  });

  it("rejects publish with both --pr and --name", async () => {
    const ctx = await setupRemoteRepo();
    const site = await writeExport(ctx.root, "cli", "cli");
    assert.equal(
      await runPagesReview([
        "publish",
        "--repo",
        ctx.repo,
        "--dir",
        site,
        "--pr",
        "9",
        "--name",
        "demo",
      ]),
      1,
    );
  });
});

describe("pages-review deploy wait", () => {
  const sha = "abc123";
  const RUN = "https://github.com/o/r/actions/runs/7";

  type Run = { status: string; conclusion?: string; attempt?: number; path?: string };

  function fakeGh(responses: Run[][]) {
    const calls: string[][] = [];
    let polls = 0;
    let clock = 0;
    const gh = async (args: string[]) => {
      calls.push(args);
      if (args[0] !== "api") {
        return "";
      }
      const runs = responses[Math.min(polls++, responses.length - 1)] ?? [];
      return JSON.stringify({
        workflow_runs: runs.map((run) => ({
          id: 7,
          path: run.path ?? "dynamic/pages/pages-build-deployment",
          status: run.status,
          conclusion: run.conclusion ?? null,
          run_attempt: run.attempt ?? 1,
          html_url: RUN,
        })),
      });
    };
    const wait = () =>
      waitForPagesDeploy({
        owner: "o",
        repo: "r",
        sha,
        gh,
        now: () => clock,
        sleep: async (ms) => {
          clock += ms;
        },
        pollMs: 1000,
        appearMs: 5000,
        timeoutMs: 20000,
      });
    const reruns = () => calls.filter((args) => args[0] === "run");
    return { calls, wait, reruns };
  }

  it("waits until the run for the pushed SHA succeeds", async () => {
    const { calls, wait, reruns } = fakeGh([
      [],
      [{ status: "queued" }],
      [{ status: "completed", conclusion: "success" }],
    ]);
    assert.deepEqual(await wait(), { state: "success", runUrl: RUN });
    assert.equal(reruns().length, 0);
    assert.match(
      calls[0]?.[1] ?? "",
      /^repos\/o\/r\/actions\/runs\?head_sha=abc123&event=dynamic$/,
    );
  });

  it("reruns a failed deploy once and reports the new attempt", async () => {
    const { wait, reruns } = fakeGh([
      [{ status: "completed", conclusion: "failure" }],
      [{ status: "completed", conclusion: "failure" }],
      [{ status: "in_progress", attempt: 2 }],
      [{ status: "completed", conclusion: "success", attempt: 2 }],
    ]);
    assert.deepEqual(await wait(), { state: "success", runUrl: RUN });
    assert.deepEqual(reruns(), [["run", "rerun", "7", "--repo", "o/r"]]);
  });

  it("reports failure when the rerun fails too", async () => {
    const { wait, reruns } = fakeGh([
      [{ status: "completed", conclusion: "failure" }],
      [{ status: "completed", conclusion: "failure", attempt: 2 }],
    ]);
    assert.deepEqual(await wait(), { state: "failure", runUrl: RUN, conclusion: "failure" });
    assert.equal(reruns().length, 1);
  });

  it("reports a missing run and a run that outlasts the timeout", async () => {
    const missing = fakeGh([[{ status: "completed", conclusion: "success", path: "other.yml" }]]);
    assert.deepEqual(await missing.wait(), { state: "missing" });
    const stuck = fakeGh([[{ status: "in_progress" }]]);
    assert.deepEqual(await stuck.wait(), { state: "running", runUrl: RUN });
  });
});

type RemoteRepo = {
  root: string;
  repo: string;
  bare: string;
};

async function setupRemoteRepo(repoSubdir = "repo"): Promise<RemoteRepo> {
  const root = await mkdtemp(join(tmpdir(), "comprehende-pages-test-"));
  roots.push(root);
  const repo = join(root, repoSubdir);
  await mkdir(repo, { recursive: true });
  const bare = join(root, "remote.git");
  await initEmptyRepo(repo);
  await writeFile(join(repo, "README.md"), "# test\n");
  await git(repo, ["add", "."]);
  await git(repo, ["commit", "-m", "init"]);
  await mkdir(bare, { recursive: true });
  await git(bare, ["init", "--bare", "-b", "main"]);
  await git(repo, ["remote", "add", "origin", bare]);
  await git(repo, ["push", "-u", "origin", "main"]);
  return { root, repo, bare };
}

async function cloneCompetitor(ctx: RemoteRepo): Promise<string> {
  const competitor = join(ctx.root, "competitor");
  await git(ctx.root, ["clone", ctx.repo, competitor]);
  await git(competitor, ["remote", "set-url", "origin", ctx.bare]);
  await git(competitor, ["config", "user.email", "comprehende@example.com"]);
  await git(competitor, ["config", "user.name", "Comprehende Fixture"]);
  await git(competitor, ["config", "commit.gpgsign", "false"]);
  return competitor;
}

async function writeExport(root: string, name: string, body: string): Promise<string> {
  const dir = join(root, name);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "index.html"), `<p>${body}</p>\n`);
  await mkdir(join(dir, "api"), { recursive: true });
  await writeFile(join(dir, "api/review.json"), "{}\n");
  return dir;
}

async function checkoutPages(ctx: RemoteRepo): Promise<string> {
  const dest = join(ctx.root, `pages-${crypto.randomUUID()}`);
  // Read the published bytes, not the line endings a Windows git config checks out.
  await git(ctx.root, [
    "clone",
    "--config",
    "core.autocrlf=false",
    "--no-local",
    "--branch",
    "gh-pages",
    "--single-branch",
    ctx.bare,
    dest,
  ]);
  return dest;
}
