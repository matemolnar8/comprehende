import assert from "node:assert/strict";
import { mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "vite-plus/test";
import { cmdIndex } from "../cli/commands.ts";
import { refCoversPath } from "../schema/identity.ts";
import { reviewFileBody, writeCoveringDocument } from "../test/covering-document.ts";
import { startServer } from "./http.ts";
import { apiHref } from "../api/paths.ts";
import type { ApiBlame } from "../api/types.ts";
import { createExampleRepo, SECRET_ADD, SECRET_DEL } from "../test/example-repo.ts";
import { commitRepo, initEmptyRepo, writeRepoFiles } from "../test/init-repo.ts";
import { git } from "../git/exec.ts";
import { showFile } from "../git/blob.ts";
import { trackServeFixture } from "../test/serve-fixture.ts";

const { roots, servers } = trackServeFixture();

describe("serve API", () => {
  it("joins live git hunks and keeps patch text out of the review document", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-serve-"));
    roots.push(root);
    const repo = await createExampleRepo(root);
    const dataPath = join(root, "review.json");
    const index = await cmdIndex(repo.root, repo.base, repo.head);
    const document = await writeCoveringDocument(dataPath, index);
    const running = await startServer({ cwd: repo.root, dataPath, port: 0 });
    servers.push(running.server);

    const health = await fetch(`${running.url}/api/health`);
    assert.equal(health.status, 200);

    const reviewRes = await fetch(new URL(apiHref({ kind: "review" }), `${running.url}/`));
    assert.equal(reviewRes.status, 200);
    const review = (await reviewRes.json()) as {
      coverage: { unassignedCount: number };
      groups: { id: string; why: string }[];
      document: { why?: string; title: string; summary: string };
      commits: { subject: string; body: string }[];
    };
    const reviewText = JSON.stringify(review.document);
    assert.equal(reviewText.includes(SECRET_ADD), false);
    assert.equal(reviewText.includes(SECRET_DEL), false);
    assert.equal(review.coverage.unassignedCount, 0);
    assert.equal(review.document.why, undefined);
    assert.equal(review.document.title, "All changes");
    assert.equal(review.document.summary, "Every hunk in the range.");
    assert.equal(review.groups[0]?.why, "Covers every hunk in the range.");
    assert.ok(review.commits.length >= 1);
    assert.equal(typeof review.commits[0]?.body, "string");
    assert.equal(review.commits[0]?.subject, "Split app hunks, rename util, widen Id");

    const group = document.groups[0];
    assert.ok(group);
    const hunksRes = await fetch(
      new URL(apiHref({ kind: "hunks", group: group.id }), `${running.url}/`),
    );
    assert.equal(hunksRes.status, 200);
    const payload = (await hunksRes.json()) as {
      files: { path: string; patch: string; complete: boolean }[];
    };
    assert.ok(payload.files.length > 0);
    assert.equal(
      payload.files.every((file) => file.complete),
      true,
    );
    assert.equal(payload.files[0]?.patch.startsWith("diff --git "), true);
    assert.equal(
      payload.files.some((file) => file.patch.includes("\nindex ")),
      true,
    );

    const appGroup = document.groups.find((item) =>
      item.hunkRefs.some((ref) => refCoversPath(ref, "src/app.ts")),
    );
    assert.ok(appGroup);
    const appHunks = await fetch(
      new URL(apiHref({ kind: "hunks", group: appGroup.id }), `${running.url}/`),
    );
    const appPayload = (await appHunks.json()) as {
      files: { path: string; patch: string; hunks: { lines: { text: string }[] }[] }[];
    };
    const texts = appPayload.files
      .flatMap((file) => file.hunks)
      .flatMap((hunk) => hunk.lines.map((line) => line.text))
      .join("\n");
    assert.equal(texts.includes(SECRET_ADD), true);
    const appPatch = appPayload.files.find((file) => file.path === "src/app.ts")?.patch;
    assert.ok(appPatch);
    assert.equal(appPatch.includes(`+${SECRET_ADD}`) || appPatch.includes(SECRET_ADD), true);
    assert.equal(appPatch.startsWith("diff --git "), true);

    const fileRes = await fetch(
      new URL(apiHref({ kind: "file", path: "src/app.ts", side: "new" }), `${running.url}/`),
    );
    assert.equal(fileRes.status, 200);
    const file = (await fileRes.json()) as { content: string };
    assert.equal(file.content.includes(SECRET_ADD), true);

    const blameRes = await fetch(
      new URL(apiHref({ kind: "blame", path: "src/app.ts", side: "new" }), `${running.url}/`),
    );
    assert.equal(blameRes.status, 200);
    const blame = (await blameRes.json()) as ApiBlame;
    assert.equal(`${blame.content}\n`, file.content);
    assert.equal(
      blame.runs.reduce((next, run) => (run.lineNumber === next ? next + run.lines : NaN), 1),
      blame.content.split("\n").length + 1,
      "runs cover every line once, in order",
    );
    const headRun = blame.runs.find((run) => run.lineNumber === 1);
    assert.deepEqual(headRun, {
      sha: repo.head,
      author: "Comprehende Fixture",
      timestamp: Date.parse("2026-01-16T12:00:00Z") / 1000,
      summary: "Split app hunks, rename util, widen Id",
      lineNumber: 1,
      lines: 1,
    });

    const overviewMd = await fetch(
      new URL(apiHref({ kind: "agent-md", target: "overview" }), `${running.url}/`),
    );
    assert.equal(overviewMd.status, 200);
    assert.match(overviewMd.headers.get("content-type") ?? "", /text\/markdown/);
    const overviewText = await overviewMd.text();
    assert.match(overviewText, /git diff --find-renames/);
    assert.match(overviewText, /All changes \(`all`\)/);
    assert.equal(overviewText.includes("+++"), false);

    const groupMd = await fetch(
      new URL(apiHref({ kind: "agent-md", target: "group", group: group.id }), `${running.url}/`),
    );
    assert.equal(groupMd.status, 200);
    assert.match(await groupMd.text(), /Review concern 01 of 01: All changes \(`all`\)/);

    const missingMd = await fetch(
      new URL(apiHref({ kind: "agent-md", target: "group", group: "nope" }), `${running.url}/`),
    );
    assert.equal(missingMd.status, 404);
  });

  it("keeps file contents at the SHAs captured when serve started", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-serve-pin-"));
    roots.push(root);
    const repo = await createExampleRepo(root);
    const dataPath = join(root, "review.json");
    const index = await cmdIndex(repo.root, repo.base, repo.head);
    const document = await writeCoveringDocument(dataPath, index);
    document.source = { baseRef: repo.base, headRef: "HEAD", range: `${repo.base}...HEAD` };
    await writeFile(dataPath, reviewFileBody(document));

    const original = await showFile(repo.root, repo.head, "src/app.ts");
    const running = await startServer({ cwd: repo.root, dataPath, port: 0 });
    servers.push(running.server);

    await writeFile(join(repo.root, "src/app.ts"), "export const hijacked = true;\n");
    await git(repo.root, ["add", "src/app.ts"]);
    await git(repo.root, ["commit", "-m", "hijack app after serve"]);

    const reviewRes = await fetch(new URL(apiHref({ kind: "review" }), `${running.url}/`));
    assert.equal(reviewRes.status, 200);
    const review = (await reviewRes.json()) as { resolved: { headSha: string; headRef: string } };
    assert.equal(review.resolved.headRef, "HEAD");
    assert.equal(review.resolved.headSha, repo.head);

    const fileRes = await fetch(
      new URL(apiHref({ kind: "file", path: "src/app.ts", side: "new" }), `${running.url}/`),
    );
    assert.equal(fileRes.status, 200);
    const file = (await fileRes.json()) as { content: string; ref: string };
    assert.equal(file.content, original);
    assert.equal(file.ref, repo.head);
    assert.equal(file.content.includes("hijacked"), false);
    assert.equal(file.content.includes(SECRET_ADD), true);

    const hunksRes = await fetch(
      new URL(apiHref({ kind: "hunks", group: document.groups[0]!.id }), `${running.url}/`),
    );
    assert.equal(hunksRes.status, 200);
    const payload = (await hunksRes.json()) as { files: { path: string; patch: string }[] };
    const appPatch = payload.files.find((item) => item.path === "src/app.ts")?.patch;
    assert.ok(appPatch);
    assert.equal(appPatch.includes("hijacked"), false);
    assert.equal(appPatch.includes(SECRET_ADD), true);
  });

  it("sends no blame runs for an empty file", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-serve-empty-"));
    roots.push(root);
    await initEmptyRepo(root);
    await writeRepoFiles(root, { "notes.txt": "one\n" });
    const base = await commitRepo(root, "Add notes");
    await writeRepoFiles(root, { "notes.txt": "" });
    const head = await commitRepo(root, "Empty notes");
    const dataPath = join(root, "review.json");
    await writeCoveringDocument(dataPath, await cmdIndex(root, base, head));
    const running = await startServer({ cwd: root, dataPath, port: 0 });
    servers.push(running.server);

    const response = await fetch(
      new URL(apiHref({ kind: "blame", path: "notes.txt", side: "new" }), `${running.url}/`),
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { runs: [], content: "" });
  });

  it("marks a file incomplete when a group holds only some of its hunks", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-serve-subset-"));
    roots.push(root);
    const repo = await createExampleRepo(root);
    const dataPath = join(root, "review.json");
    const index = await cmdIndex(repo.root, repo.base, repo.head);
    const document = await writeCoveringDocument(dataPath, index);
    const appHunks = index.hunks.filter((hunk) => hunk.path === "src/app.ts");
    assert.ok(appHunks.length >= 2);
    const first = appHunks[0];
    assert.ok(first);
    document.groups = [
      {
        id: "app-first",
        title: "First app hunk",
        why: "Only the first hunk of app.ts.",
        summary: "A subset of app.ts.",
        suggestedOrder: 0,
        hunkRefs: [first],
      },
      {
        id: "app-rest",
        title: "Remaining app hunks",
        why: "The rest of app.ts.",
        summary: "The other app.ts hunks.",
        suggestedOrder: 1,
        hunkRefs: appHunks.slice(1),
      },
    ];
    await writeFile(dataPath, reviewFileBody(document));

    const running = await startServer({ cwd: repo.root, dataPath, port: 0 });
    servers.push(running.server);

    const firstRes = await fetch(
      new URL(apiHref({ kind: "hunks", group: "app-first" }), `${running.url}/`),
    );
    assert.equal(firstRes.status, 200);
    const firstPayload = (await firstRes.json()) as {
      files: { path: string; complete: boolean }[];
    };
    assert.equal(firstPayload.files.find((file) => file.path === "src/app.ts")?.complete, false);

    const restRes = await fetch(
      new URL(apiHref({ kind: "hunks", group: "app-rest" }), `${running.url}/`),
    );
    assert.equal(restRes.status, 200);
    const restPayload = (await restRes.json()) as { files: { path: string; complete: boolean }[] };
    assert.equal(restPayload.files.find((file) => file.path === "src/app.ts")?.complete, false);
  });

  it("serves hunks from the loaded diff without another git read", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-serve-no-git-"));
    roots.push(root);
    const repo = await createExampleRepo(root);
    const dataPath = join(root, "review.json");
    const index = await cmdIndex(repo.root, repo.base, repo.head);
    const document = await writeCoveringDocument(dataPath, index);
    const running = await startServer({ cwd: repo.root, dataPath, port: 0 });
    servers.push(running.server);

    const hunksUrl = new URL(
      apiHref({ kind: "hunks", group: document.groups[0]!.id }),
      `${running.url}/`,
    );
    const first = await fetch(hunksUrl);
    assert.equal(first.status, 200);
    const loaded = await first.text();

    // Every git read fails from here on.
    await rename(join(repo.root, ".git"), join(repo.root, "git-gone"));

    const second = await fetch(hunksUrl);
    assert.equal(second.status, 200);
    assert.equal(await second.text(), loaded);
  });

  it("takes the next free port when the requested one is in use", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-serve-port-"));
    roots.push(root);
    const repo = await createExampleRepo(root);
    const dataPath = join(root, "review.json");
    await writeCoveringDocument(dataPath, await cmdIndex(repo.root, repo.base, repo.head));

    const first = await startServer({ cwd: repo.root, dataPath, port: 0 });
    servers.push(first.server);
    const second = await startServer({ cwd: repo.root, dataPath, port: first.port });
    servers.push(second.server);

    assert.ok(second.port > first.port);
    assert.equal((await fetch(`${first.url}/api/health`)).status, 200);
    assert.equal((await fetch(`${second.url}/api/health`)).status, 200);
  });

  it("serves a rebuilt UI, and the start-up copy of files the rebuild removed", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-serve-ui-"));
    roots.push(root);
    const repo = await createExampleRepo(root);
    const dataPath = join(root, "review.json");
    await writeCoveringDocument(dataPath, await cmdIndex(repo.root, repo.base, repo.head));
    const uiRoot = join(root, "ui");
    await mkdir(join(uiRoot, "assets"), { recursive: true });
    await writeFile(join(uiRoot, "index.html"), "<!doctype html>\n");
    await writeFile(join(uiRoot, "assets/chunk-old.js"), "// old\n");
    // A build that has truncated this chunk but not yet written it when serve starts.
    await writeFile(join(uiRoot, "assets/chunk-torn.js"), "");

    const running = await startServer({ cwd: repo.root, dataPath, port: 0, uiRoot });
    servers.push(running.server);
    await rm(uiRoot, { recursive: true });

    const index = await fetch(`${running.url}/`);
    assert.equal(index.status, 200);
    assert.equal(await index.text(), "<!doctype html>\n");
    const chunk = await fetch(`${running.url}/assets/chunk-old.js`);
    assert.equal(chunk.status, 200);
    assert.equal(chunk.headers.get("content-type"), "text/javascript; charset=utf-8");
    assert.equal(await chunk.text(), "// old\n");

    await mkdir(join(uiRoot, "assets"), { recursive: true });
    await writeFile(join(uiRoot, "index.html"), "<!doctype html>\n<!-- new -->\n");
    await writeFile(join(uiRoot, "assets/chunk-old.js"), "// o");
    await writeFile(join(uiRoot, "assets/chunk-new.js"), "// new\n");
    await writeFile(join(uiRoot, "assets/chunk-torn.js"), "// torn\n");
    assert.equal(await (await fetch(`${running.url}/`)).text(), "<!doctype html>\n<!-- new -->\n");
    // A build mid-way through rewriting a hashed chunk must not win over the start-up copy.
    const oldChunk = await fetch(`${running.url}/assets/chunk-old.js`);
    assert.equal(await oldChunk.text(), "// old\n");
    assert.equal(oldChunk.headers.get("cache-control"), "public, max-age=31536000, immutable");
    // A chunk new since start-up may still be mid-write, so the browser must not keep it.
    const newChunk = await fetch(`${running.url}/assets/chunk-new.js`);
    assert.equal(await newChunk.text(), "// new\n");
    assert.equal(newChunk.headers.get("cache-control"), "no-store");
    const tornChunk = await fetch(`${running.url}/assets/chunk-torn.js`);
    assert.equal(await tornChunk.text(), "// torn\n");
    assert.equal(tornChunk.headers.get("cache-control"), "no-store");
    assert.equal((await fetch(`${running.url}/assets/missing.js`)).status, 404);
  });
});
