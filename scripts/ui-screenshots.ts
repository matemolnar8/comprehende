#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { basename, isAbsolute, join, relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { chromium, type Browser, type Page } from "@playwright/test";
import { THEME_FILE } from "../src/api/theme.ts";
import { git } from "../src/git/exec.ts";
import { loadDocument } from "../src/review/load.ts";
import { startServer } from "../src/server/http.ts";
import { decodePng } from "../src/test/png.ts";
import { collectRuntimeErrors } from "../src/test/runtime-errors.ts";
import { THEME_STORAGE_KEY, type ResolvedTheme } from "../src/ui/lib/theme.ts";
import { loadEvalCase } from "./eval/case.ts";
import { addDetachedWorktree, CASE_BUNDLE, cloneCaseBundle } from "./eval/clone.ts";

// A real pull request from an eval case, with the review a model wrote for it during an eval run.
const CASE_ID = "cigster-99";
const REVIEW_FILE = "ui-screenshots.review.json";

const BUILD_INPUT_FILES = [
  "package.json",
  "pnpm-lock.yaml",
  "tsconfig.json",
  "vite.config.ts",
  "vite-shiki-langs.ts",
  "vite-ui-assets.ts",
] as const;

const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 },
} as const;

type Scene = {
  name: string;
  hash: string;
  viewport: keyof typeof VIEWPORTS;
  theme: ResolvedTheme;
  act?: (page: Page) => Promise<void>;
};

const group = (id: string) => `#group/${encodeURIComponent(id)}`;

const SCENES: readonly Scene[] = [
  { name: "1-overview", hash: "#overview", viewport: "desktop", theme: "light" },
  { name: "2-group", hash: group("living-room"), viewport: "desktop", theme: "dark" },
  { name: "3-group-many-files", hash: group("harness"), viewport: "desktop", theme: "light" },
  {
    name: "4-inspector-blame",
    hash: group("qr-fix"),
    viewport: "desktop",
    theme: "dark",
    act: async (page) => {
      await page
        .getByRole("button", { name: /open file/i })
        .first()
        .click();
      const blameLoaded = page.waitForResponse((res) => res.url().includes("/api/blame/"));
      await page.getByRole("button", { name: "Blame", exact: true }).click();
      await blameLoaded;
      await page
        .locator('[aria-busy="true"]')
        .waitFor({ state: "detached" })
        .catch(() => {});
      await waitForVisibleSyntax(page, ".review-inspector diffs-container");
    },
  },
  {
    name: "5-images",
    hash: group("visual-adoption"),
    viewport: "desktop",
    theme: "light",
    act: async (page) => {
      await page.getByRole("button", { name: /\.png/ }).first().click();
    },
  },
  { name: "6-mobile-group", hash: group("living-room"), viewport: "mobile", theme: "dark" },
  {
    name: "7-comment-lines",
    hash: group("living-room"),
    viewport: "desktop",
    theme: "light",
    act: async (page) => {
      await commentOnLine(page, 2, "Extract this wait into a helper. Three specs repeat it.");
      await startLineComment(page, 12);
      await fillComposer(page, "Is **5 s** enough on CI? See `waitForPairing`.");
    },
  },
  {
    name: "8-comment-brief",
    hash: group("living-room"),
    viewport: "desktop",
    theme: "dark",
    act: async (page) => {
      await commentOnText(
        page,
        /· Why$/,
        "The why cites the ticket. Link the PR that asked for it too.",
      );
      await page.getByRole("button", { name: /^Comment on .* · Tradeoff$/ }).click();
      await fillComposer(page, "Flaky TV pairing would block **every** merge. Can we retry once?");
      await page.getByRole("button", { name: "Preview", exact: true }).click();
    },
  },
  {
    name: "9-comments-prompt",
    hash: group("living-room"),
    viewport: "desktop",
    theme: "light",
    act: async (page) => {
      await commentOnLine(page, 2, "Extract this wait into a helper. Three specs repeat it.");
      await commentOnText(page, /· Why$/, "Link the PR that asked for it too.");
      await commentOnText(page, /· Tradeoff$/, "Can we retry the pairing once?");
      await page.getByRole("button", { name: /^Your comments/ }).click();
      await page.getByText("Prompt", { exact: true }).click();
    },
  },
  {
    name: "10-mobile-comment",
    hash: group("living-room"),
    viewport: "mobile",
    theme: "light",
    act: async (page) => {
      await page.getByRole("button", { name: /^Comment on .*· Why$/ }).click();
      // iOS Safari zooms the page into a focused field whose text is under 16px.
      const size = await page.evaluate(
        "parseFloat(getComputedStyle(document.activeElement).fontSize)",
      );
      if (typeof size !== "number" || size < 16) {
        throw new Error(
          `The comment box text is ${String(size)}px on a phone. iOS zooms under 16px.`,
        );
      }
      if (await page.getByText("to save").isVisible()) {
        throw new Error("The keyboard save hint shows on a phone.");
      }
      await fillComposer(page, "Does this hold on a phone?");
    },
  },
];

async function fillComposer(page: Page, body: string): Promise<void> {
  const textarea = page.locator("textarea").first();
  await textarea.waitFor({ state: "visible" });
  await textarea.fill(body);
}

/** Hover the nth changed line and press Pierre's gutter "+". The composer opens under it. */
async function startLineComment(page: Page, line: number): Promise<void> {
  await waitForVisibleSyntax(page);
  const target = page.locator('[data-line-type="change-addition"][data-line]').nth(line);
  const plus = page.locator("diffs-container [data-utility-button]:visible").first();
  await target.scrollIntoViewIfNeeded();
  await target.hover();
  await plus.waitFor({ state: "visible", timeout: 5000 });
  await page.evaluate("new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))");
  await plus.click({ force: true });
}

async function waitForVisibleSyntax(page: Page, selector = "diffs-container"): Promise<void> {
  await page.waitForFunction(
    `(sel) => {
      const containers = [...document.querySelectorAll(sel)].filter((host) => {
        const rect = host.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && rect.top < window.innerHeight && rect.bottom > 0;
      });
      if (containers.length === 0) return false;
      return containers.every((host) => {
        const root = host.shadowRoot ?? host;
        return root.querySelector("[data-line] span[style]") !== null;
      });
    }`,
    selector,
  );
}

async function commentOnLine(page: Page, line: number, body: string): Promise<void> {
  await startLineComment(page, line);
  await fillComposer(page, body);
  await page.getByRole("button", { name: "Add comment" }).click();
}

async function commentOnText(page: Page, label: RegExp, body: string): Promise<void> {
  await page.getByRole("button", { name: new RegExp(`^Comment on .*${label.source}`) }).click();
  await fillComposer(page, body);
  await page.getByRole("button", { name: "Add comment" }).click();
}

async function settle(page: Page): Promise<void> {
  await page.locator('[aria-busy="false"]').first().waitFor();
  await page.waitForFunction("document.querySelectorAll('[aria-busy=\"true\"]').length === 0");
  // Strings, because scripts/ compiles without the DOM lib.
  await page.evaluate("document.fonts.ready");
  // Wait for visible images to decode and visible diffs to mount lines.
  await page.evaluate(`(async () => {
    const imgs = [...document.querySelectorAll("img")].filter((img) => {
      const style = getComputedStyle(img);
      return style.display !== "none" && style.visibility !== "hidden";
    });
    await Promise.all(imgs.map(async (img) => {
      if (!img.complete) {
        await new Promise((done) => {
          img.addEventListener("load", done, { once: true });
          img.addEventListener("error", done, { once: true });
        });
      }
      if (img.naturalWidth > 0) await img.decode().catch(() => {});
    }));
  })()`);
  await page.waitForFunction(`(() => {
    const containers = [...document.querySelectorAll("diffs-container")].filter((host) => {
      const rect = host.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && rect.top < window.innerHeight && rect.bottom > 0;
    });
    if (containers.length === 0) return true;
    return containers.every((host) => {
      const root = host.shadowRoot ?? host;
      return root.querySelector("[data-line]") !== null;
    });
  })()`);
  // Wait briefly for Shiki highlighting on visible diffs that carry a grammar.
  await page
    .waitForFunction(
      `(() => {
        const containers = [...document.querySelectorAll("diffs-container")].filter((host) => {
          const rect = host.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0 && rect.top < window.innerHeight && rect.bottom > 0;
        });
        if (containers.length === 0) return true;
        return containers.some((host) => {
          const root = host.shadowRoot ?? host;
          return root.querySelector("[data-line] span[style]") !== null;
        });
      })()`,
      undefined,
      { timeout: 3000 },
    )
    .catch(() => {});
  await page.evaluate("new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))");
}

async function shootGroup(opts: {
  browser: Browser;
  baseUrl: string;
  outDir: string;
  entries: readonly { index: number; scene: Scene }[];
  written: string[];
}): Promise<void> {
  const first = opts.entries[0]?.scene;
  if (first === undefined) {
    return;
  }
  const context = await opts.browser.newContext({
    viewport: VIEWPORTS[first.viewport],
    // A phone: touch input, so the coarse-pointer styles apply.
    ...(first.viewport === "mobile"
      ? { deviceScaleFactor: 2, isMobile: true, hasTouch: true }
      : {}),
    colorScheme: first.theme,
    reducedMotion: "reduce",
  });
  await context.addInitScript(([key, value]) => localStorage.setItem(key, value), [
    THEME_STORAGE_KEY,
    first.theme,
  ] as const);
  const page = await context.newPage();
  const runtimeErrors = collectRuntimeErrors(page);
  let lastHash: string | undefined;
  let dirtyComments = false;
  try {
    for (const { index, scene } of opts.entries) {
      const errorsBefore = runtimeErrors.length;
      if (dirtyComments) {
        await page.evaluate(
          `(() => { localStorage.clear(); localStorage.setItem(${JSON.stringify(THEME_STORAGE_KEY)}, ${JSON.stringify(scene.theme)}); })()`,
        );
      }
      if (lastHash === undefined) {
        await page.goto(`${opts.baseUrl}/${scene.hash}`);
      } else if (dirtyComments || lastHash === scene.hash) {
        await page.goto(`${opts.baseUrl}/${scene.hash}`);
        await page.reload();
      } else {
        await page.goto(`${opts.baseUrl}/${scene.hash}`);
      }
      await settle(page);
      if (scene.act !== undefined) {
        await scene.act(page);
        await settle(page);
        dirtyComments = true;
      } else {
        dirtyComments = false;
      }
      if (runtimeErrors.length > errorsBefore) {
        throw new Error(
          `Scene ${scene.name} hit runtime errors:\n${runtimeErrors.slice(errorsBefore).join("\n")}`,
        );
      }
      const file = join(opts.outDir, sceneFile(scene));
      await page.screenshot({ path: file });
      opts.written[index] = file;
      lastHash = scene.hash;
    }
  } finally {
    await context.close();
  }
}

function newestMtime(path: string): number {
  let max = 0;
  const st = statSync(path, { throwIfNoEntry: false });
  if (st === undefined) {
    return 0;
  }
  if (!st.isDirectory()) {
    return st.mtimeMs;
  }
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

function needsBuild(packageRoot: string): boolean {
  const outputs = [join(packageRoot, "dist/ui/index.html"), join(packageRoot, "dist/cli/main.js")];
  let oldestOutput = Number.POSITIVE_INFINITY;
  for (const out of outputs) {
    const st = statSync(out, { throwIfNoEntry: false });
    if (st === undefined) {
      return true;
    }
    oldestOutput = Math.min(oldestOutput, st.mtimeMs);
  }
  let newestInput = newestMtime(join(packageRoot, "src"));
  for (const file of BUILD_INPUT_FILES) {
    newestInput = Math.max(newestInput, newestMtime(join(packageRoot, file)));
  }
  return newestInput > oldestOutput;
}

async function buildRepo(
  packageRoot: string,
  root: string,
  theme: string | undefined,
): Promise<{ cwd: string; dataPath: string }> {
  const caseDir = join(packageRoot, "eval/cases", CASE_ID);
  const spec = await loadEvalCase(caseDir);
  const cwd = join(root, "repo");
  const head = existsSync(cwd)
    ? (await git(cwd, ["rev-parse", "HEAD"], { allowFail: true })).trim()
    : "";
  if (head !== spec.head) {
    await rm(root, { recursive: true, force: true });
    const bare = join(root, "repo.git");
    await cloneCaseBundle({
      bundle: join(caseDir, CASE_BUNDLE),
      dest: bare,
      base: spec.base,
      repoUrl: spec.repo,
    });
    await addDetachedWorktree(bare, cwd, spec.head);
  }
  // The UI starts on the project theme, so an empty one shows the built-in colours over a home theme.
  await mkdir(join(cwd, ".comprehende"), { recursive: true });
  if (theme === undefined) {
    await writeFile(join(cwd, THEME_FILE), "{}");
  } else {
    await copyFile(theme, join(cwd, THEME_FILE));
  }
  const dataPath = join(root, "review.json");
  await copyFile(join(packageRoot, "scripts", REVIEW_FILE), dataPath);
  // Fail early when the saved review no longer parses under the current schema.
  await loadDocument(dataPath);
  return { cwd, dataPath };
}

async function runUiScreenshots(opts: {
  packageRoot: string;
  outDir: string;
  /** A theme file to serve the case with, as its `.comprehende/theme.json`. */
  theme?: string;
  /** Scene names to shoot; all when unset. */
  scenes?: readonly string[];
  rebuild?: boolean;
}): Promise<string[]> {
  const scenes = pickScenes(opts.scenes);
  if (opts.rebuild === true || needsBuild(opts.packageRoot)) {
    execFileSync("pnpm", ["build"], { cwd: opts.packageRoot, stdio: "inherit" });
  }
  const reposRoot = join(opts.packageRoot, "fixtures/screenshot-repos");
  await rm(opts.outDir, { recursive: true, force: true });
  await mkdir(opts.outDir, { recursive: true });

  const [built, browser] = await Promise.all([
    buildRepo(opts.packageRoot, reposRoot, opts.theme),
    chromium.launch(),
  ]);
  try {
    const running = await startServer({ cwd: built.cwd, dataPath: built.dataPath, port: 0 });
    try {
      const written = Array.from<string>({ length: scenes.length });
      const groups = new Map<string, { index: number; scene: Scene }[]>();
      scenes.forEach((scene, index) => {
        const key = `${scene.viewport}:${scene.theme}`;
        const bucket = groups.get(key) ?? [];
        bucket.push({ index, scene });
        groups.set(key, bucket);
      });
      await Promise.all(
        [...groups.values()].map((entries) =>
          shootGroup({ browser, baseUrl: running.url, outDir: opts.outDir, entries, written }),
        ),
      );
      for (const file of written) {
        console.log(file);
      }
      return written;
    } finally {
      running.server.close();
    }
  } finally {
    await browser.close();
  }
}

function sceneFile(scene: Scene): string {
  return `${scene.name}.${scene.theme}.png`;
}

function pickScenes(names: readonly string[] | undefined): readonly Scene[] {
  if (names === undefined || names.length === 0) {
    return SCENES;
  }
  const unknown = names.filter((name) => !SCENES.some((scene) => scene.name === name));
  if (unknown.length > 0) {
    throw new Error(
      `unknown scene ${unknown.join(", ")}; scenes: ${SCENES.map((scene) => scene.name).join(", ")}`,
    );
  }
  return SCENES.filter((scene) => names.includes(scene.name));
}

/** Names of the shots that differ from the PNG of the same name in `baselineDir`, with why. */
async function compareScreenshots(
  files: readonly string[],
  baselineDir: string,
): Promise<string[]> {
  const differing: string[] = [];
  for (const file of files) {
    const name = basename(file);
    let baseline: Buffer;
    try {
      baseline = await readFile(join(baselineDir, name));
    } catch {
      differing.push(`${name}: no baseline`);
      continue;
    }
    const before = decodePng(baseline);
    const after = decodePng(await readFile(file));
    if (before.width !== after.width || before.height !== after.height) {
      differing.push(
        `${name}: ${before.width}×${before.height} px, now ${after.width}×${after.height} px`,
      );
      continue;
    }
    let changed = 0;
    for (let i = 0; i < after.rgba.length; i += 4) {
      for (let c = 0; c < 4; c += 1) {
        // Text antialiasing can wobble by a step or two between runs.
        if (Math.abs((after.rgba[i + c] ?? 0) - (before.rgba[i + c] ?? 0)) > 2) {
          changed += 1;
          break;
        }
      }
    }
    if (changed > 0) {
      differing.push(`${name}: ${changed} pixels differ`);
    }
  }
  return differing;
}

if (import.meta.main) {
  const packageRoot = join(import.meta.dirname, "..");
  const argv = process.argv.slice(2);
  try {
    const { values } = parseArgs({
      // pnpm passes its `--` through.
      args: argv[0] === "--" ? argv.slice(1) : argv,
      options: {
        out: { type: "string" },
        theme: { type: "string" },
        scene: { type: "string", multiple: true },
        compare: { type: "string" },
        rebuild: { type: "boolean" },
      },
    });
    const outDir = resolve(values.out ?? join(packageRoot, "fixtures/screenshots"));
    const compare = values.compare === undefined ? undefined : resolve(values.compare);
    const inOut = compare === undefined ? "" : relative(outDir, compare);
    if (compare !== undefined && !inOut.startsWith("..") && !isAbsolute(inOut)) {
      throw new Error("--compare must name a folder outside --out, which is emptied first");
    }
    const written = await runUiScreenshots({
      packageRoot,
      outDir,
      theme: values.theme === undefined ? undefined : resolve(values.theme),
      scenes: values.scene?.flatMap((value) => value.split(",")),
      rebuild: values.rebuild,
    });
    if (compare !== undefined) {
      const differing = await compareScreenshots(written, compare);
      if (differing.length > 0) {
        throw new Error(`Scenes that differ from ${compare}:\n${differing.join("\n")}`);
      }
      console.log(`All ${written.length} scenes match ${compare}.`);
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
