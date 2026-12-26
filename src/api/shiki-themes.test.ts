import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, describe, it } from "vite-plus/test";
import {
  parseShikiThemesManifest,
  SHIKI_THEMES_FILE,
  shikiThemeId,
  themeChunksToKeep,
  unusedShikiThemeChunkPaths,
  unusedShikiThemeChunks,
  type ShikiThemesManifest,
} from "./shiki-themes.ts";

const roots: string[] = [];

afterAll(() => {
  for (const root of roots) {
    rmSync(root, { recursive: true, force: true });
  }
});

const manifest: ShikiThemesManifest = {
  version: 1,
  chunks: [
    "assets/shiki-theme-github-light-aaa.js",
    "assets/shiki-theme-github-dark-bbb.js",
    "assets/shiki-theme-catppuccin-latte-ccc.js",
    "assets/shiki-theme-pierre-dark-ddd.js",
  ],
  files: {
    "github-light": ["assets/shiki-theme-github-light-aaa.js"],
    "github-dark": ["assets/shiki-theme-github-dark-bbb.js"],
    "catppuccin-latte": ["assets/shiki-theme-catppuccin-latte-ccc.js"],
    "pierre-dark": ["assets/shiki-theme-pierre-dark-ddd.js"],
  },
};

describe("shiki theme manifest", () => {
  it("parses a v1 manifest and rejects invalid inputs", () => {
    assert.deepEqual(parseShikiThemesManifest(manifest), manifest);
    assert.equal(parseShikiThemesManifest({ version: 2, chunks: [], files: {} }), undefined);
    assert.equal(parseShikiThemesManifest(null), undefined);
  });

  it("extracts theme ids from shiki and pierre theme modules while skipping index entrypoints", () => {
    assert.equal(
      shikiThemeId("/x/node_modules/@shikijs/themes/dist/github-dark.mjs"),
      "github-dark",
    );
    assert.equal(
      shikiThemeId("C:\\x\\node_modules\\@pierre\\theme\\dist\\pierre-dark.mjs"),
      "pierre-dark",
    );
    assert.equal(
      shikiThemeId("/x/node_modules/@pierre/theme/themes/pierre-light.json"),
      "pierre-light",
    );
    assert.equal(shikiThemeId("/x/node_modules/@pierre/theme/dist/index.mjs"), undefined);
    assert.equal(shikiThemeId("/x/node_modules/@shikijs/langs/dist/typescript.mjs"), undefined);
  });

  it("keeps default light and dark themes and drops all others", () => {
    assert.deepEqual(themeChunksToKeep(manifest, ["github-light", "unknown"]), [
      "assets/shiki-theme-github-light-aaa.js",
    ]);
    assert.deepEqual(unusedShikiThemeChunks(manifest).sort(), [
      "assets/shiki-theme-catppuccin-latte-ccc.js",
      "assets/shiki-theme-pierre-dark-ddd.js",
    ]);
    assert.deepEqual(
      unusedShikiThemeChunks(manifest, ["github-light", "missing-theme"]),
      [],
      "a missing required theme keeps all chunks instead of pruning blindly",
    );
  });

  it("lists absolute paths and .map siblings for unused theme chunks", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-themes-"));
    roots.push(root);
    await writeFile(join(root, SHIKI_THEMES_FILE), `${JSON.stringify(manifest)}\n`);

    const excluded = await unusedShikiThemeChunkPaths(root);
    assert.equal(excluded.has(resolve(root, "assets/shiki-theme-github-light-aaa.js")), false);
    assert.equal(excluded.has(resolve(root, "assets/shiki-theme-github-dark-bbb.js")), false);
    assert.equal(excluded.has(resolve(root, "assets/shiki-theme-catppuccin-latte-ccc.js")), true);
    assert.equal(
      excluded.has(resolve(root, "assets/shiki-theme-catppuccin-latte-ccc.js.map")),
      true,
    );
    assert.equal(excluded.has(resolve(root, "assets/shiki-theme-pierre-dark-ddd.js")), true);
  });

  it("returns an empty set when the manifest is missing", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-themes-none-"));
    roots.push(root);
    const excluded = await unusedShikiThemeChunkPaths(root);
    assert.equal(excluded.size, 0);
  });
});
