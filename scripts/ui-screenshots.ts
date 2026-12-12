#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { basename, isAbsolute, join, relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { chromium, type Browser, type Page } from "@playwright/test";
import { THEME_FILE } from "../src/api/theme.ts";
import { loadDocument } from "../src/review/load.ts";
import { startServer } from "../src/server/http.ts";
import { decodePng } from "../src/test/png.ts";
import { THEME_STORAGE_KEY, type ResolvedTheme } from "../src/ui/lib/theme.ts";
import { loadEvalCase } from "./eval/case.ts";
import { addDetachedWorktree, CASE_BUNDLE, cloneCaseBundle } from "./eval/clone.ts";

// A real pull request from an eval case, with the review a model wrote for it during an eval run.
const CASE_ID = "cigster-99";
const REVIEW_FILE = "ui-screenshots.review.json";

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
      await page.getByRole("button", { name: "Blame", exact: true }).click();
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
      await page.keyboard.type("Is **5 s** enough on CI? See `waitForPairing`.");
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
      await page.keyboard.type("Flaky TV pairing would block **every** merge. Can we retry once?");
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
      await page.keyboard.type("Does this hold on a phone?");
    },
  },
];

/** Hover the nth changed line and press Pierre's gutter "+". The composer opens under it. */
async function startLineComment(page: Page, line: number): Promise<void> {
  await page.locator('[data-line-type="change-addition"][data-line]').nth(line).hover();
  // One "+" follows the pointer. Let it reach the hovered line before the click.
  await page.waitForTimeout(150);
  await page.locator("[data-utility-button]:visible").first().click();
}

async function commentOnLine(page: Page, line: number, body: string): Promise<void> {
  await startLineComment(page, line);
  await page.keyboard.type(body);
  await page.getByRole("button", { name: "Add comment" }).click();
}

async function commentOnText(page: Page, label: RegExp, body: string): Promise<void> {
  await page.getByRole("button", { name: new RegExp(`^Comment on .*${label.source}`) }).click();
  await page.keyboard.type(body);
  await page.getByRole("button", { name: "Add comment" }).click();
}

async function settle(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle");
  await page.locator('[aria-busy="false"]').first().waitFor();
  // Strings, because scripts/ compiles without the DOM lib.
  await page.evaluate("document.fonts.ready");
  // Pierre paints diffs a few frames after the payload lands.
  await page.evaluate("new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))");
  await page.waitForTimeout(400);
}

async function shoot(opts: {
  browser: Browser;
  baseUrl: string;
  file: string;
  scene: Scene;
}): Promise<void> {
  const { scene } = opts;
  const context = await opts.browser.newContext({
    viewport: VIEWPORTS[scene.viewport],
    // A phone: touch input, so the coarse-pointer styles apply.
    ...(scene.viewport === "mobile"
      ? { deviceScaleFactor: 2, isMobile: true, hasTouch: true }
      : {}),
    colorScheme: scene.theme,
    reducedMotion: "reduce",
  });
  await context.addInitScript(([key, value]) => localStorage.setItem(key, value), [
    THEME_STORAGE_KEY,
    scene.theme,
  ] as const);
  const page = await context.newPage();
  const runtimeErrors: string[] = [];
  page.on("pageerror", (error) => {
    runtimeErrors.push(`pageerror: ${error.message}`);
  });
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      runtimeErrors.push(`console.error: ${msg.text()}`);
    }
  });
  page.on("response", (res) => {
    const status = res.status();
    const url = res.url();
    if (status >= 500 || (status >= 400 && url.includes("/api/"))) {
      runtimeErrors.push(`HTTP ${status} ${url}`);
    }
  });
  try {
    await page.goto(`${opts.baseUrl}/${scene.hash}`);
    await settle(page);
    if (scene.act !== undefined) {
      await scene.act(page);
      await settle(page);
    }
    if (runtimeErrors.length > 0) {
      throw new Error(`Scene ${scene.name} hit runtime errors:\n${runtimeErrors.join("\n")}`);
    }
    await page.screenshot({ path: opts.file });
  } finally {
    await context.close();
  }
}

async function buildRepo(
  packageRoot: string,
  root: string,
  theme: string | undefined,
): Promise<{ cwd: string; dataPath: string }> {
  const caseDir = join(packageRoot, "eval/cases", CASE_ID);
  const spec = await loadEvalCase(caseDir);
  const bare = join(root, "repo.git");
  await cloneCaseBundle({
    bundle: join(caseDir, CASE_BUNDLE),
    dest: bare,
    base: spec.base,
    repoUrl: spec.repo,
  });
  const cwd = join(root, "repo");
  await addDetachedWorktree(bare, cwd, spec.head);
  // The UI starts on the project theme, so an empty one shows the built-in colours over a home theme.
  await mkdir(join(cwd, ".comprehende"));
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

export async function runUiScreenshots(opts: {
  packageRoot: string;
  outDir: string;
  /** A theme file to serve the case with, as its `.comprehende/theme.json`. */
  theme?: string;
  /** Scene names to shoot; all when unset. */
  scenes?: readonly string[];
}): Promise<string[]> {
  const scenes = pickScenes(opts.scenes);
  execFileSync("pnpm", ["build"], { cwd: opts.packageRoot, stdio: "inherit" });
  const reposRoot = join(opts.packageRoot, "fixtures/screenshot-repos");
  await rm(reposRoot, { recursive: true, force: true });
  await rm(opts.outDir, { recursive: true, force: true });
  await mkdir(opts.outDir, { recursive: true });

  const built = await buildRepo(opts.packageRoot, reposRoot, opts.theme);
  const browser = await chromium.launch();
  try {
    const running = await startServer({ cwd: built.cwd, dataPath: built.dataPath, port: 0 });
    try {
      const written: string[] = [];
      for (const scene of scenes) {
        const file = join(opts.outDir, sceneFile(scene));
        await shoot({ browser, baseUrl: running.url, file, scene });
        console.log(file);
        written.push(file);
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
export async function compareScreenshots(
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
