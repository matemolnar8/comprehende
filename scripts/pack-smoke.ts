#!/usr/bin/env node

import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { mkdtemp, readdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { readPackageVersionFromDir } from "../src/package-root.ts";
import { createExampleRepo } from "../src/test/example-repo.ts";

const execFileAsync = promisify(execFile);
const repoRoot = join(import.meta.dirname, "..");
const roots: string[] = [];

const BUILD_INPUT_FILES = [
  "package.json",
  "pnpm-lock.yaml",
  "tsconfig.json",
  "vite.config.ts",
  "vite-shiki-langs.ts",
  "vite-ui-assets.ts",
] as const;

function newestMtime(path: string): number {
  const st = statSync(path, { throwIfNoEntry: false });
  if (st === undefined) {
    return 0;
  }
  if (!st.isDirectory()) {
    return st.mtimeMs;
  }
  let max = 0;
  for (const entry of readdirSync(path, { withFileTypes: true })) {
    const child = join(path, entry.name);
    if (entry.isDirectory()) {
      max = Math.max(max, newestMtime(child));
    } else if (entry.isFile()) {
      max = Math.max(max, statSync(child).mtimeMs);
    }
  }
  return max;
}

function buildIsFresh(): boolean {
  let oldestOutput = Number.POSITIVE_INFINITY;
  for (const rel of ["dist/ui/index.html", "dist/cli/main.js"]) {
    const st = statSync(join(repoRoot, rel), { throwIfNoEntry: false });
    if (st === undefined) {
      return false;
    }
    oldestOutput = Math.min(oldestOutput, st.mtimeMs);
  }
  let newestInput = newestMtime(join(repoRoot, "src"));
  for (const file of BUILD_INPUT_FILES) {
    newestInput = Math.max(newestInput, newestMtime(join(repoRoot, file)));
  }
  return newestInput <= oldestOutput;
}

async function execCapture(
  cmd: string,
  args: readonly string[],
  cwd?: string,
): Promise<{ status: number; stdout: string; stderr: string }> {
  try {
    const { stdout, stderr } = await execFileAsync(cmd, args, {
      cwd,
      encoding: "utf8",
      maxBuffer: 16 * 1024 * 1024,
    });
    return { status: 0, stdout, stderr };
  } catch (error) {
    if (error instanceof Error && "code" in error && typeof error.code === "number") {
      const stdout = "stdout" in error && typeof error.stdout === "string" ? error.stdout : "";
      const stderr = "stderr" in error && typeof error.stderr === "string" ? error.stderr : "";
      return { status: error.code, stdout, stderr };
    }
    throw error;
  }
}

try {
  await run();
} finally {
  for (const root of roots) {
    rmSync(root, { recursive: true, force: true });
  }
}

async function run(): Promise<void> {
  const [packDir, installDir, work, version] = await Promise.all([
    mkdtemp(join(tmpdir(), "comprehende-pack-")),
    mkdtemp(join(tmpdir(), "comprehende-install-")),
    mkdtemp(join(tmpdir(), "comprehende-cwd-")),
    readPackageVersionFromDir(repoRoot),
  ]);
  roots.push(packDir, installDir, work);

  const packArgs = buildIsFresh()
    ? [
        "--config.ignore-scripts=true",
        "pack",
        "--pack-gzip-level",
        "1",
        "--pack-destination",
        packDir,
      ]
    : ["pack", "--pack-gzip-level", "1", "--pack-destination", packDir];

  // Build the example fixture repo concurrently with packing and installing the tarball.
  const repoPromise = createExampleRepo(work);
  await Promise.all([
    execFileAsync("pnpm", packArgs, { cwd: repoRoot, maxBuffer: 16 * 1024 * 1024 }),
    writeFile(
      join(installDir, "package.json"),
      `${JSON.stringify({ name: "pack-smoke-consumer", private: true }, null, 2)}\n`,
    ),
  ]);

  const tarball = join(packDir, `comprehende-${version}.tgz`);
  assert.equal(existsSync(tarball), true, `expected ${tarball}`);

  const [listingRes, pkgRes] = await Promise.all([
    execFileAsync("tar", ["-tzf", tarball], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 }),
    execFileAsync("tar", ["-xOf", tarball, "package/package.json"], { encoding: "utf8" }),
    execFileAsync(
      "npm",
      ["install", tarball, "--omit=dev", "--no-audit", "--no-fund", "--prefer-offline"],
      { cwd: installDir, maxBuffer: 16 * 1024 * 1024 },
    ),
  ]);

  const listing = listingRes.stdout.split("\n");
  for (const required of [
    "package/dist/cli/main.js",
    "package/dist/ui/index.html",
    "package/skills/comprehende/SKILL.md",
  ]) {
    assert.equal(listing.includes(required), true, `tarball missing ${required}`);
  }
  assert.equal(
    listing.some((path) => path.includes("skills-next")),
    false,
    "tarball must not include skills-next",
  );

  const packedPkg: unknown = JSON.parse(pkgRes.stdout);
  const packedDependencies: unknown = isRecord(packedPkg) ? packedPkg.dependencies : undefined;
  assert.deepEqual(
    Object.keys(packedDependencies ?? {}).sort(),
    ["culori", "zod"],
    "packed tarball may depend on culori and zod only",
  );

  const bin = join(installDir, "node_modules/.bin/comprehende");
  assert.equal(existsSync(bin), true, "installed package must expose the comprehende bin");
  assert.equal(
    existsSync(join(installDir, "node_modules/comprehende/node_modules/@pierre")),
    false,
    "npx install must not pull @pierre/diffs",
  );

  const repo = await repoPromise;
  const dataPath = join(work, "review.json");

  const [versionRes, helpRes, indexOut, reviewRes] = await Promise.all([
    execFileAsync(bin, ["--version"], { encoding: "utf8" }),
    execFileAsync(bin, ["--help"], { encoding: "utf8" }),
    execCapture(bin, ["index", "--base", repo.base, "--head", repo.head], repo.root),
    execFileAsync(bin, ["review", "--base", repo.base, "--head", repo.head, "--data", dataPath], {
      cwd: repo.root,
      encoding: "utf8",
    }),
  ]);

  assert.equal(
    versionRes.stdout.trim(),
    version,
    `packed bin --version: ${JSON.stringify(versionRes.stdout)}`,
  );
  assert.match(helpRes.stdout, /review\s+\[--base/);
  assert.doesNotMatch(helpRes.stdout, /^\s+index\s/m);
  assert.equal(indexOut.status, 1, "packed bin must reject index");
  assert.match(indexOut.stderr, /Unknown command: index/);
  assert.equal(reviewRes.stdout.trim(), dataPath);

  const skeletonRaw: unknown = JSON.parse(await readFile(dataPath, "utf8"));
  assert.ok(isRecord(skeletonRaw), "review skeleton must be a JSON object");
  assert.equal(skeletonRaw.title, "Untitled");
  assert.equal(skeletonRaw.why, undefined);
  assert.equal(skeletonRaw.lookFor, undefined);
  const skeletonGroups = skeletonRaw.groups;
  assert.ok(Array.isArray(skeletonGroups) && isRecord(skeletonGroups[0]));
  const skeletonHunks = skeletonGroups[0]?.hunkRefs;
  assert.ok(
    Array.isArray(skeletonHunks) && skeletonHunks.length > 0,
    "review skeleton must list hunk refs",
  );
  const groupId = skeletonGroups[0]?.id;
  if (typeof groupId !== "string") {
    throw new Error("review skeleton group is missing id");
  }

  const filledPath = join(work, "review-filled.json");
  await writeFile(
    filledPath,
    `${JSON.stringify(
      {
        ...skeletonRaw,
        title: "Example review",
        summary: "Summarizes all hunks in the example repo.",
        groups: [
          {
            ...skeletonGroups[0],
            why: undefined,
            summary: "Covers every changed file in the example diff.",
          },
        ],
      },
      null,
      2,
    )}\n`,
  );

  const exportParent = await mkdtemp(join(tmpdir(), "comprehende-export-"));
  roots.push(exportParent);
  const outDir = join(exportParent, "site");

  const runServeCheck = async (): Promise<void> => {
    const child = spawn(bin, ["serve", "--data", dataPath, "--port", "0"], {
      cwd: repo.root,
      stdio: ["ignore", "pipe", "pipe"],
    });
    try {
      const url = await waitForLocalhost(child);
      const [health, page] = await Promise.all([fetch(`${url}/api/health`), fetch(url)]);
      assert.equal(health.status, 200);
      assert.equal(page.status, 200);
      const html = await page.text();
      assert.match(html, /<div id="root">/);
    } finally {
      child.kill("SIGTERM");
      await waitForExit(child);
    }
  };

  const [draftValidate, validateRes, , exportRes] = await Promise.all([
    execCapture(bin, ["validate", "--data", dataPath], repo.root),
    execFileAsync(bin, ["validate", "--data", filledPath], { cwd: repo.root, encoding: "utf8" }),
    runServeCheck(),
    execFileAsync(bin, ["export", "--data", dataPath, "--out", outDir], {
      cwd: repo.root,
      encoding: "utf8",
    }),
  ]);

  assert.equal(draftValidate.status, 1, "validate must reject an unfilled skeleton draft");
  assert.match(draftValidate.stderr, /draft:/);
  assert.match(validateRes.stdout, /^ok\s/);
  const exportOut = exportRes.stdout;
  assert.equal(existsSync(join(outDir, "index.html")), true, "export must copy the UI");
  assert.equal(
    existsSync(join(outDir, "api/review.json")),
    true,
    "export must write frozen review JSON",
  );
  assert.equal(
    existsSync(join(outDir, "api/agent/overview.md")),
    true,
    "export must write overview agent markdown",
  );
  assert.equal(
    existsSync(join(outDir, `api/agent/groups/${groupId}.md`)),
    true,
    "export must write group agent markdown",
  );
  const overviewMd = await readFile(join(outDir, "api/agent/overview.md"), "utf8");
  assert.match(overviewMd, /git diff --find-renames/);
  assert.match(overviewMd, new RegExp(`\\[groups/${groupId}\\.md\\]\\(groups/${groupId}\\.md\\)`));
  assert.doesNotMatch(overviewMd, /@@ -/);
  assert.equal(overviewMd.includes("+++"), false, "agent markdown must not include patch text");
  assert.equal(existsSync(join(outDir, ".git")), false, "export must not copy git");
  assert.match(exportOut, /\/site/);

  const packedUi = join(installDir, "node_modules/comprehende/dist/ui");
  const packedAssets = await readdir(join(packedUi, "assets"));
  assert.equal(
    packedAssets.filter((file) => file.endsWith(".woff")).length,
    0,
    "prebuilt UI must ship .woff2 only and drop legacy .woff fonts",
  );
  assert.ok(
    packedAssets.some((file) => file.endsWith(".woff2")),
    "prebuilt UI must keep .woff2 font assets",
  );
  assert.equal(
    packedAssets.filter((file) => /^wasm-[A-Za-z0-9_-]+\.js$/.test(file)).length,
    1,
    "prebuilt UI must deduplicate the Oniguruma wasm chunk to a single file",
  );
  const packedChunks = await readChunks(join(packedUi, "shiki-langs.json"));
  assert.ok(packedChunks.length > 20, "prebuilt UI must keep every highlighter chunk");
  assert.ok(
    packedChunks.every((file) => existsSync(join(packedUi, file))),
    "serve UI must keep unused highlighter files on disk",
  );
  assert.ok(
    packedChunks.some((file) => file.includes("shiki-lang-python")),
    "serve UI must still include unused languages such as python",
  );

  const exportedChunks = await readChunks(join(outDir, "shiki-langs.json"));
  const kept = exportedChunks.filter((file) => existsSync(join(outDir, file)));
  const dropped = exportedChunks.filter((file) => !existsSync(join(outDir, file)));
  assert.ok(
    kept.some((file) => file.includes("shiki-lang-typescript")),
    "export must keep typescript",
  );
  assert.ok(
    kept.some((file) => file.includes("shiki-lang-markdown")),
    "export must keep markdown",
  );
  assert.ok(
    dropped.some((file) => file.includes("shiki-lang-python")),
    "export must drop unused python",
  );
  assert.ok(dropped.length > kept.length, "export must drop most highlighter files");

  const packedThemeChunks = await readChunks(join(packedUi, "shiki-themes.json"));
  assert.ok(packedThemeChunks.length > 20, "prebuilt UI must keep every theme chunk");
  const keptThemes = packedThemeChunks.filter((file) => existsSync(join(outDir, file)));
  const droppedThemes = packedThemeChunks.filter((file) => !existsSync(join(outDir, file)));
  assert.ok(
    keptThemes.some((file) => file.includes("shiki-theme-github-light")),
    "export must keep github-light theme",
  );
  assert.ok(
    keptThemes.some((file) => file.includes("shiki-theme-github-dark")),
    "export must keep github-dark theme",
  );
  assert.ok(
    droppedThemes.some((file) => file.includes("shiki-theme-catppuccin-latte")),
    "export must drop unused themes",
  );
  assert.ok(
    droppedThemes.some((file) => file.includes("shiki-theme-pierre-dark")),
    "export must drop unused pierre themes",
  );

  console.log("pack-smoke ok");
}

async function readChunks(path: string): Promise<string[]> {
  const manifest: unknown = JSON.parse(await readFile(path, "utf8"));
  const chunks: unknown = isRecord(manifest) ? manifest.chunks : undefined;
  assert.ok(
    Array.isArray(chunks) && chunks.every((chunk) => typeof chunk === "string"),
    `${path} must list its chunks`,
  );
  return chunks;
}

function waitForLocalhost(child: ReturnType<typeof spawn>): Promise<string> {
  return new Promise((resolve, reject) => {
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      reject(new Error(`serve timed out\nstdout:\n${stdout}\nstderr:\n${stderr}`));
    }, 15_000);
    child.stdout?.on("data", (chunk: Buffer) => {
      stdout += chunk.toString();
      const match = stdout.match(/http:\/\/127\.0\.0\.1:\d+/);
      if (match?.[0] !== undefined) {
        clearTimeout(timer);
        resolve(match[0]);
      }
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("exit", (code) => {
      if (code !== 0 && code !== null) {
        clearTimeout(timer);
        reject(new Error(`serve exited ${code}\nstdout:\n${stdout}\nstderr:\n${stderr}`));
      }
    });
  });
}

function waitForExit(child: ReturnType<typeof spawn>): Promise<void> {
  if (child.exitCode !== null) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    child.once("exit", () => resolve());
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
