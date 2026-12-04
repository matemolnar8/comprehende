#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import { copyFile, mkdir, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { chromium, type Browser, type Page } from "playwright";
import { THEME_FILE } from "../src/api/theme.ts";
import { loadDocument } from "../src/review/load.ts";
import { startServer } from "../src/server/http.ts";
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
  try {
    await page.goto(`${opts.baseUrl}/${scene.hash}`);
    await settle(page);
    if (scene.act !== undefined) {
      await scene.act(page);
      await settle(page);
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
}): Promise<string[]> {
  execFileSync("pnpm", ["build"], { cwd: opts.packageRoot, stdio: "inherit" });
  const reposRoot = join(opts.packageRoot, "fixtures/screenshot-repos");
  await rm(reposRoot, { recursive: true, force: true });
  await rm(opts.outDir, { recursive: true, force: true });
  await mkdir(opts.outDir, { recursive: true });

  const built = await buildRepo(opts.packageRoot, reposRoot, opts.theme);
  const running = await startServer({ cwd: built.cwd, dataPath: built.dataPath, port: 0 });
  const written: string[] = [];
  try {
    const browser = await chromium.launch();
    try {
      for (const scene of SCENES) {
        const file = join(opts.outDir, `${scene.name}.${scene.theme}.png`);
        await shoot({ browser, baseUrl: running.url, file, scene });
        console.log(file);
        written.push(file);
      }
      return written;
    } finally {
      await browser.close();
    }
  } finally {
    running.server.close();
  }
}

if (import.meta.main) {
  const packageRoot = join(import.meta.dirname, "..");
  const { values } = parseArgs({
    options: { out: { type: "string" }, theme: { type: "string" } },
  });
  try {
    await runUiScreenshots({
      packageRoot,
      outDir: values.out ?? join(packageRoot, "fixtures/screenshots"),
      theme: values.theme === undefined ? undefined : resolve(values.theme),
    });
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
