import assert from "node:assert/strict";
import { mkdtemp, mkdir, readdir, readFile, symlink, writeFile } from "node:fs/promises";
import { existsSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, it } from "vite-plus/test";
import { cmdIndex } from "../cli/commands.ts";
import { parseReviewJson } from "../schema/review.ts";
import { startServer, startStaticSite } from "../server/http.ts";
import {
  coveringDocument,
  reviewFileBody,
  writeCoveringDocument,
} from "../test/covering-document.ts";
import { createExampleRepo, SECRET_ADD, SECRET_DEL } from "../test/example-repo.ts";
import { listResources } from "./live.ts";
import { apiHref } from "./paths.ts";
import type { ApiReview } from "./types.ts";
import { exportStaticSite } from "./snapshot.ts";

const roots: string[] = [];
const servers: { close: (cb: (error?: Error) => void) => void }[] = [];

afterAll(async () => {
  await Promise.all(
    servers.map(
      (server) =>
        new Promise<void>((resolve, reject) => {
          server.close((error) => (error ? reject(error) : resolve()));
        }),
    ),
  );
  for (const root of roots) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe("export static site", () => {
  it("matches live serve payloads on the example fixture", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-export-"));
    roots.push(root);
    const repo = await createExampleRepo(join(root, "repo"));
    const dataPath = join(root, "review.json");
    const index = await cmdIndex(repo.root, repo.base, repo.head);
    const groupId = "all-changes";
    const covering = coveringDocument(index);
    const groups = covering.groups.map((group) => ({ ...group, id: groupId }));
    await writeFile(dataPath, reviewFileBody({ ...covering, groups }));

    const uiRoot = join(root, "ui");
    await mkdir(uiRoot);
    await writeFile(join(uiRoot, "index.html"), '<!doctype html><div id="root"></div>\n');

    const live = await startServer({ cwd: repo.root, dataPath, port: 0, uiRoot });
    servers.push(live.server);

    const outDir = join(root, "site");
    const { ctx } = await exportStaticSite({ cwd: repo.root, dataPath, outDir, uiRoot });

    assert.equal(existsSync(join(outDir, ".git")), false);
    assert.equal(existsSync(join(outDir, "index.html")), true);
    assert.equal(existsSync(join(outDir, "api/agent/overview.md")), true);
    assert.equal(existsSync(join(outDir, `api/agent/groups/${groupId}.md`)), true);

    const frozen = await startStaticSite(outDir, 0);
    servers.push(frozen.server);

    const liveShell = await fetch(`${live.url}/`);
    const frozenShell = await fetch(`${frozen.url}/`);
    assert.equal(liveShell.status, 200);
    assert.equal(frozenShell.status, 200);
    assert.equal(await liveShell.text(), await frozenShell.text());

    const resources = listResources(ctx);
    assert.ok(resources.length > 4);

    for (const resource of resources) {
      const href = new URL(apiHref(resource), `${live.url}/`).href;
      const liveRes = await fetch(href);
      const frozenRes = await fetch(new URL(apiHref(resource), `${frozen.url}/`).href);
      assert.equal(frozenRes.status, liveRes.status, `${apiHref(resource)} status`);
      if (liveRes.status !== 200) {
        continue;
      }
      if (resource.kind === "image") {
        assert.deepEqual(
          Buffer.from(await frozenRes.arrayBuffer()),
          Buffer.from(await liveRes.arrayBuffer()),
          apiHref(resource),
        );
        continue;
      }
      if (resource.kind === "agent-md") {
        assert.equal(await frozenRes.text(), await liveRes.text(), apiHref(resource));
        continue;
      }
      if (resource.kind === "review") {
        const liveReview = (await liveRes.json()) as ApiReview;
        const frozenReview = (await frozenRes.json()) as ApiReview;
        assert.equal(realpathSync(liveReview.repo.root ?? ""), realpathSync(repo.root));
        assert.equal(frozenReview.repo.root, null, "an export never names a local folder");
        assert.deepEqual(frozenReview, { ...liveReview, repo: { ...liveReview.repo, root: null } });
        continue;
      }
      assert.deepEqual(await frozenRes.json(), await liveRes.json(), apiHref(resource));
    }

    const review = (await (
      await fetch(new URL(apiHref({ kind: "review" }), `${frozen.url}/`))
    ).json()) as {
      document: unknown;
      groups: { hunkCount: number }[];
    };
    const reviewText = JSON.stringify(review.document);
    assert.equal(reviewText.includes(SECRET_ADD), false);
    assert.equal(reviewText.includes(SECRET_DEL), false);
    assert.ok((review.groups[0]?.hunkCount ?? 0) >= 4);
    const saved = parseReviewJson(reviewText);
    assert.ok(saved.ok, "the hosted document is a review.json refresh can read");

    const app = await fetch(
      new URL(apiHref({ kind: "file", path: "src/app.ts", side: "new" }), `${frozen.url}/`),
    );
    assert.equal(app.status, 200);
    const file = (await app.json()) as { content: string };
    assert.equal(file.content.includes(SECRET_ADD), true);

    assert.equal(
      existsSync(join(outDir, "api/blame/new/src/app.ts.json")),
      true,
      "export keeps blame for normal code files",
    );
    assert.equal(
      existsSync(join(outDir, "api/blame/new/lib/keep.ts.json")),
      false,
      "export omits blame for pure renames",
    );
    assert.equal(
      existsSync(join(outDir, "api/blame/new/src/beta.copy.ts.json")),
      false,
      "export omits blame for pure copies",
    );
  });

  it("exports highlighter chunks for exactly the languages in the diff", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-export-only-langs-"));
    roots.push(root);
    const repo = await createExampleRepo(join(root, "repo"));
    const dataPath = join(root, "review.json");
    await writeCoveringDocument(dataPath, await cmdIndex(repo.root, repo.base, repo.head));

    const allLangs = [
      "typescript",
      "markdown",
      "python",
      "rust",
      "go",
      "java",
      "css",
      "html",
      "javascript",
      "json",
    ];
    const chunkOf = (lang: string) => `assets/shiki-lang-${lang}-hash.js`;
    const uiRoot = join(root, "ui");
    await mkdir(join(uiRoot, "assets"), { recursive: true });
    await writeFile(join(uiRoot, "index.html"), '<!doctype html><div id="root"></div>\n');
    await writeFile(join(uiRoot, "assets/index-hash.js"), "// app\n");
    await writeFile(
      join(uiRoot, "shiki-langs.json"),
      `${JSON.stringify({
        version: 1,
        chunks: allLangs.map(chunkOf),
        files: Object.fromEntries(allLangs.map((lang) => [lang, [chunkOf(lang)]])),
        lookup: {
          ts: "typescript",
          md: "markdown",
          py: "python",
          rs: "rust",
          go: "go",
          java: "java",
          json: "json",
        },
      })}\n`,
    );
    for (const lang of allLangs) {
      await writeFile(join(uiRoot, chunkOf(lang)), `// ${lang}\n`);
    }

    const outDir = join(root, "site");
    await exportStaticSite({ cwd: repo.root, dataPath, outDir, uiRoot });

    assert.deepEqual((await readdir(join(outDir, "assets"))).sort(), [
      "index-hash.js",
      "shiki-lang-markdown-hash.js",
      "shiki-lang-typescript-hash.js",
    ]);
  });

  it("exports only the default Shiki theme chunks and prunes unused ones", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-export-only-themes-"));
    roots.push(root);
    const repo = await createExampleRepo(join(root, "repo"));
    const dataPath = join(root, "review.json");
    await writeCoveringDocument(dataPath, await cmdIndex(repo.root, repo.base, repo.head));

    const allThemes = ["github-light", "github-dark", "catppuccin-latte", "pierre-dark"];
    const chunkOf = (theme: string) => `assets/shiki-theme-${theme}-hash.js`;
    const uiRoot = join(root, "ui");
    await mkdir(join(uiRoot, "assets"), { recursive: true });
    await writeFile(join(uiRoot, "index.html"), '<!doctype html><div id="root"></div>\n');
    await writeFile(join(uiRoot, "assets/index-hash.js"), "// app\n");
    await writeFile(
      join(uiRoot, "shiki-themes.json"),
      `${JSON.stringify({
        version: 1,
        chunks: allThemes.map(chunkOf),
        files: Object.fromEntries(allThemes.map((theme) => [theme, [chunkOf(theme)]])),
      })}\n`,
    );
    for (const theme of allThemes) {
      await writeFile(join(uiRoot, chunkOf(theme)), `// ${theme}\n`);
    }

    const outDir = join(root, "site");
    await exportStaticSite({ cwd: repo.root, dataPath, outDir, uiRoot });

    assert.deepEqual((await readdir(join(outDir, "assets"))).sort(), [
      "index-hash.js",
      "shiki-theme-github-dark-hash.js",
      "shiki-theme-github-light-hash.js",
    ]);
  });

  it("carries the repository theme into the exported review", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-export-theme-"));
    roots.push(root);
    const repo = await createExampleRepo(join(root, "repo"));
    const dataPath = join(root, "review.json");
    await writeCoveringDocument(dataPath, await cmdIndex(repo.root, repo.base, repo.head));
    const theme = { radius: "0.5rem", dark: { primary: "#fbbf24" } };
    await mkdir(join(repo.root, ".comprehende"));
    await writeFile(join(repo.root, ".comprehende/theme.json"), JSON.stringify(theme));

    const uiRoot = join(root, "ui");
    await mkdir(uiRoot);
    await writeFile(join(uiRoot, "index.html"), "<!doctype html>\n");
    const outDir = join(root, "site");
    await exportStaticSite({ cwd: repo.root, dataPath, outDir, uiRoot });

    const review = JSON.parse(await readFile(join(outDir, "api/review.json"), "utf8")) as ApiReview;
    assert.deepEqual(
      review.themes.filter((item) => item.source === "project"),
      [{ source: "project", theme }],
    );
  });

  it("refuses unresolved source refs", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-export-badref-"));
    roots.push(root);
    const repo = await createExampleRepo(join(root, "repo"));
    const dataPath = join(root, "review.json");
    const index = await cmdIndex(repo.root, repo.base, repo.head);
    const document = await writeCoveringDocument(dataPath, index);
    document.source.baseRef = "no-such-base";
    await writeFile(dataPath, reviewFileBody(document));

    const uiRoot = join(root, "ui");
    await mkdir(uiRoot);
    await writeFile(join(uiRoot, "index.html"), "<!doctype html>\n");

    await assert.rejects(
      () => exportStaticSite({ cwd: repo.root, dataPath, outDir: join(root, "site"), uiRoot }),
      /no-such-base|Needed a single revision|unknown revision|ambiguous argument/i,
    );
  });

  it("refuses exporting inside the git work tree or through a symlink into it, while allowing sibling prefixes", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-export-inside-"));
    roots.push(root);
    const repo = await createExampleRepo(join(root, "repo"));
    const dataPath = join(root, "review.json");
    await writeCoveringDocument(dataPath, await cmdIndex(repo.root, repo.base, repo.head));

    const uiRoot = join(root, "ui");
    await mkdir(uiRoot);
    await writeFile(join(uiRoot, "index.html"), "<!doctype html>\n");

    const subdir = join(repo.root, "export-subdir");
    await assert.rejects(
      () => exportStaticSite({ cwd: repo.root, dataPath, outDir: subdir, uiRoot }),
      /refusing to write export inside the git work tree/,
    );
    assert.equal(existsSync(subdir), false);

    const nested = join(repo.root, "a", "b", "export");
    await assert.rejects(
      () => exportStaticSite({ cwd: repo.root, dataPath, outDir: nested, uiRoot }),
      /refusing to write export inside the git work tree/,
    );
    assert.equal(existsSync(join(repo.root, "a")), false);

    if (process.platform !== "win32") {
      const linkToRepo = join(root, "repo-link");
      await symlink(repo.root, linkToRepo);
      await assert.rejects(
        () =>
          exportStaticSite({
            cwd: repo.root,
            dataPath,
            outDir: join(linkToRepo, "via-symlink"),
            uiRoot,
          }),
        /refusing to write export inside the git work tree/,
      );
      assert.equal(existsSync(join(repo.root, "via-symlink")), false);
    }

    const siblingPrefix = join(root, "repo-export");
    await exportStaticSite({ cwd: repo.root, dataPath, outDir: siblingPrefix, uiRoot });
    assert.equal(existsSync(join(siblingPrefix, "index.html")), true);
  });
});
