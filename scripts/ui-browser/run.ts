#!/usr/bin/env node
/**
 * `pnpm test:ui`: drives the fixture review in Chromium and WebKit and checks DOM state and
 * computed style. `node:test`, not Vitest, so `vp test` never needs a browser.
 * `pnpm test:ui -- --browser webkit` runs one engine. To pick tests, run
 * `node --test-name-pattern=<regex> scripts/ui-browser/run.ts`.
 */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { parseArgs } from "node:util";
import {
  chromium,
  webkit,
  type Browser,
  type BrowserContextOptions,
  type Locator,
  type Page,
} from "playwright";
import { THEME_FILE } from "../../src/api/theme.ts";
import { startServer, type RunningServer } from "../../src/server/http.ts";
import {
  MIXED_GROUP_APP,
  MIXED_GROUP_APP_TEST,
  MIXED_GROUP_GUIDE,
  MIXED_GROUP_IMAGES,
  MIXED_GROUP_LEGACY,
} from "../../src/test/covering-document.ts";
import { EXAMPLE_IMAGES, IMAGE_BASE_RGB, IMAGE_HEAD_RGB } from "../../src/test/example-repo.ts";
import { decodePng } from "../../src/test/png.ts";
import { buildExampleFixture } from "../build-fixture.ts";

const packageRoot = join(import.meta.dirname, "../..");
const ENGINES = { chromium, webkit } as const;

const argv = process.argv.slice(2);
const { values } = parseArgs({
  // pnpm passes its `--` through.
  args: argv[0] === "--" ? argv.slice(1) : argv,
  options: { browser: { type: "string", multiple: true } },
});
const engines = (values.browser ?? Object.keys(ENGINES))
  .flatMap((value) => value.split(","))
  .map((name) => {
    if (!Object.hasOwn(ENGINES, name)) {
      throw new Error(`unknown --browser ${name}; use ${Object.keys(ENGINES).join(", ")}`);
    }
    return ENGINES[name as keyof typeof ENGINES];
  });

const DESKTOP: BrowserContextOptions = { viewport: { width: 1440, height: 900 } };
// Touch input, so the coarse-pointer styles apply.
const PHONE: BrowserContextOptions = {
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
};

// The fixture repo's project theme. The UI must paint it from the first frame that shows the review.
const THEME = { light: { background: "#fdf6e3" } };
const THEME_BACKGROUND = "rgb(253, 246, 227)";

let server: RunningServer;
let dir: string;

before(async () => {
  execFileSync("pnpm", ["build"], {
    cwd: packageRoot,
    stdio: ["ignore", "ignore", "inherit"],
    shell: process.platform === "win32",
  });
  dir = await mkdtemp(join(tmpdir(), "comprehende-ui-"));
  const built = await buildExampleFixture(dir);
  await mkdir(join(built.repo.root, ".comprehende"));
  await writeFile(join(built.repo.root, THEME_FILE), JSON.stringify(THEME));
  server = await startServer({ cwd: built.repo.root, dataPath: built.dataPath, port: 0 });
});

after(async () => {
  server?.server.close();
  if (dir !== undefined) {
    await rm(dir, { recursive: true, force: true });
  }
});

for (const engine of engines) {
  // `node:test` queues suites and tests itself; their promises only settle at the end.
  void describe(engine.name(), () => {
    let browser: Browser;
    before(async () => {
      browser = await engine.launch();
    });
    after(() => browser?.close());

    const test = (
      name: string,
      context: BrowserContextOptions,
      run: (page: Page) => Promise<void>,
    ): void => {
      void it(name, async () => {
        const opened = await browser.newContext({ reducedMotion: "reduce", ...context });
        opened.setDefaultTimeout(5000);
        try {
          await run(await opened.newPage());
        } finally {
          await opened.close();
        }
      });
    };

    test("letter shortcuts work with Caps Lock on", DESKTOP, async (page) => {
      await open(page, group(MIXED_GROUP_APP));
      // A letter with no Shift held is what Caps Lock sends.
      const wrap = page.getByRole("button", { name: "Wrap", exact: true });
      const toggled = (await wrap.getAttribute("aria-pressed")) === "true" ? "false" : "true";
      await page.keyboard.press("W");
      await wrap.and(page.locator(`[aria-pressed="${toggled}"]`)).waitFor();
      await page.keyboard.press("O");
      await page.waitForURL(/#overview$/);
    });

    test("a held ] steps one group, not one per key repeat", DESKTOP, async (page) => {
      await open(page, group(MIXED_GROUP_APP));
      await page.keyboard.down("]");
      await page.keyboard.down("]");
      await page.keyboard.down("]");
      await page.keyboard.up("]");
      await page.waitForURL(new RegExp(`${group(MIXED_GROUP_APP_TEST)}$`));
      await frames(page, 2);
      assert.match(page.url(), new RegExp(`${group(MIXED_GROUP_APP_TEST)}$`));
    });

    test("Enter held on a web citation opens one tab", DESKTOP, async (page) => {
      await page.addInitScript(() => {
        window.open = (url) => {
          const root = document.documentElement;
          root.dataset.opened = `${root.dataset.opened ?? ""} ${String(url)}`.trim();
          return null;
        };
      });
      await open(page, group(MIXED_GROUP_APP));
      await page.getByRole("link", { name: "#1" }).first().focus();
      await page.keyboard.down("Enter");
      await page.keyboard.down("Enter");
      await page.keyboard.down("Enter");
      await page.keyboard.up("Enter");
      await frames(page, 2);
      assert.equal(
        await page.evaluate(() => document.documentElement.dataset.opened),
        "https://example.com/issues/1",
      );
    });

    test(
      "rendered Markdown shows HTML as elements and images as pictures",
      DESKTOP,
      async (page) => {
        await open(page, group(MIXED_GROUP_GUIDE));
        await page.locator("details summary", { hasText: "Why beta" }).waitFor();
        // A block that renders as nothing shows its source as code. Anywhere else, a tag is a bug.
        const tagsAsText = await page.evaluate(() => {
          const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          const found: string[] = [];
          for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
            if (
              /<\/?[a-z][\w-]*[\s>]/i.test(node.nodeValue ?? "") &&
              !node.parentElement?.closest("pre")
            ) {
              found.push(node.nodeValue ?? "");
            }
          }
          return found;
        });
        assert.deepEqual(tagsAsText, []);
        // One image this change adds pixels to, one it leaves alone.
        for (const alt of ["Taller shot", "Architecture"]) {
          const image = page.getByRole("img", { name: alt, exact: true });
          await image.scrollIntoViewIfNeeded();
          await image.evaluate((img: HTMLImageElement) =>
            img.complete && img.naturalWidth > 0
              ? undefined
              : new Promise((resolve, reject) => {
                  img.addEventListener("load", resolve, { once: true });
                  img.addEventListener("error", () => reject(new Error(`${img.alt} failed`)));
                }),
          );
          assert.equal(await image.evaluate((img) => img.closest("pre, code") === null), true);
        }
      },
    );

    test("image cards fit the larger image in each direction", DESKTOP, async (page) => {
      await open(page, group(MIXED_GROUP_IMAGES));
      for (const [path, size] of Object.entries(EXAMPLE_IMAGES)) {
        const width = Math.max(size.base[0], size.head[0]);
        const height = Math.max(size.base[1], size.head[1]);
        const card = imageCard(page, path);
        await card.scrollIntoViewIfNeeded();
        await card.getByText(`${width} × ${height} px`).waitFor();
        const box = await card.locator('img[alt="Head"]').boundingBox();
        assert.ok(box !== null, path);
        assert.ok(Math.abs(box.width / box.height - width / height) < 0.02, `${path} stage ratio`);
      }
    });

    test("the image slider never shows head pixels on the base side", DESKTOP, async (page) => {
      await open(page, group(MIXED_GROUP_IMAGES));
      await page.getByRole("button", { name: "Slider" }).first().click();
      const base = { is: IMAGE_BASE_RGB };
      const head = { is: IMAGE_HEAD_RGB };
      const notHead = { not: IMAGE_HEAD_RGB };
      // The base is half as tall as the head: its empty lower half must not show the head.
      await expectPixels(imageCard(page, "images/taller.png"), [
        [0.25, 0.25, base],
        [0.25, 0.75, notHead],
        [0.75, 0.75, head],
      ]);
      const wider = imageCard(page, "images/wider.png");
      await expectPixels(wider, [
        [0.25, 0.5, base],
        [0.75, 0.5, head],
      ]);
      // All base: the narrow base leaves the right half empty, and the head stays hidden.
      await wider.getByRole("slider", { name: "Drag to compare" }).focus();
      await page.keyboard.press("End");
      await expectPixels(wider, [
        [0.25, 0.5, base],
        [0.75, 0.5, notHead],
      ]);
      await expectPixels(imageCard(page, "images/smaller.png"), [
        [0.25, 0.5, base],
        [0.75, 0.5, head],
      ]);
    });

    test("focus ranges open on an added and on a deleted file", DESKTOP, async (page) => {
      await open(page, group(MIXED_GROUP_APP_TEST));
      await page.getByText("The test fails when").waitFor();
      await page.getByText('if (name !== "beta")').waitFor();
      await open(page, group(MIXED_GROUP_LEGACY));
      await page.getByText("Both exports go with the file.").waitFor();
      await page.getByText("export const legacy = 1;").waitFor();
    });

    test("line numbers stay aligned where they gain a digit", DESKTOP, async (page) => {
      await open(page, group(MIXED_GROUP_APP));
      const cells = await Promise.all(
        ["99", "100", "101"].map(async (line) => {
          const cell = page.locator(`[data-column-number="${line}"]`).first();
          await cell.scrollIntoViewIfNeeded();
          return cell.evaluate((el) => ({
            right: Math.round(el.getBoundingClientRect().right),
            fits: el.scrollWidth <= el.clientWidth,
          }));
        }),
      );
      assert.equal(new Set(cells.map((cell) => cell.right)).size, 1, JSON.stringify(cells));
      assert.ok(
        cells.every((cell) => cell.fits),
        JSON.stringify(cells),
      );
    });

    test("text fields are at least 16px on a touch screen", PHONE, async (page) => {
      await open(page, group(MIXED_GROUP_APP));
      await page.getByRole("button", { name: /^Comment on .*· Why$/ }).click();
      await page.locator("textarea").first().waitFor();
      // iOS Safari zooms the page into a focused field whose text is under 16px.
      const sizes = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>("input, textarea, select, [contenteditable]")]
          .filter(
            (el) =>
              !(el instanceof HTMLInputElement) ||
              ["text", "search", "email", "url", "tel", "password", "number"].includes(el.type),
          )
          .map((el) => ({
            field: el.getAttribute("aria-label") ?? el.getAttribute("placeholder") ?? el.tagName,
            px: parseFloat(getComputedStyle(el).fontSize),
          })),
      );
      assert.ok(sizes.length > 0);
      assert.deepEqual(
        sizes.filter((size) => size.px < 16),
        [],
      );
    });

    test("the phone Groups sheet opens, picks a group, and closes", PHONE, async (page) => {
      await open(page, "#overview");
      const sheet = page.getByRole("dialog", { name: "Groups" });
      await page.getByRole("button", { name: "Groups" }).click();
      await sheet.waitFor();
      await sheet.getByText("Remove legacy").click();
      await sheet.waitFor({ state: "hidden" });
      await page.waitForURL(new RegExp(`${group(MIXED_GROUP_LEGACY)}$`));
      await page.getByRole("button", { name: "Groups" }).click();
      await sheet.waitFor();
      await page.keyboard.press("Escape");
      await sheet.waitFor({ state: "hidden" });
    });

    for (const reducedMotion of ["no-preference", "reduce"] as const) {
      const motion: BrowserContextOptions = { ...DESKTOP, reducedMotion };
      test(
        `the project theme paints from the first frame (${reducedMotion} motion)`,
        motion,
        async (page) => {
          // A mutation callback runs after the task that commits the review, before any paint. A
          // background that is not the theme's by then flashes the built-in colours.
          await page.addInitScript(() => {
            const seen = new Set<string>();
            new MutationObserver(() => {
              if (document.querySelector("[aria-busy]") !== null) {
                seen.add(getComputedStyle(document.body).backgroundColor);
                document.documentElement.dataset.paints = [...seen].join("|");
              }
            }).observe(document, { childList: true, subtree: true });
          });
          await open(page, "#overview");
          assert.equal(
            await page.evaluate(() => document.documentElement.dataset.paints),
            THEME_BACKGROUND,
          );
        },
      );
    }
  });
}

function group(id: string): string {
  return `#group/${encodeURIComponent(id)}`;
}

async function open(page: Page, hash: string): Promise<void> {
  await page.goto(`${server.url}/${hash}`);
  await page.locator('[aria-busy="false"]').first().waitFor();
}

function frames(page: Page, count: number): Promise<void> {
  return page.evaluate(
    (n) =>
      new Promise<void>((resolve) => {
        const step = (left: number) =>
          left === 0 ? resolve() : requestAnimationFrame(() => step(left - 1));
        step(n);
      }),
    count,
  );
}

function imageCard(page: Page, path: string): Locator {
  return page.locator("article").filter({ hasText: path.slice(path.lastIndexOf("/")) });
}

type Rgb = readonly [number, number, number];
type PixelCheck = readonly [x: number, y: number, want: { is: Rgb } | { not: Rgb }];

/** Reads pixels of the card's image frame at fractions of its size, after the images load. */
async function expectPixels(card: Locator, checks: readonly PixelCheck[]): Promise<void> {
  const frame = card.locator('img[alt="Base"]').locator("xpath=../..");
  await card.scrollIntoViewIfNeeded();
  for (const alt of ["Base", "Head"]) {
    await card.locator(`img[alt="${alt}"]`).evaluate((img: HTMLImageElement) => img.decode());
  }
  const shot = decodePng(await frame.screenshot({ animations: "disabled" }));
  for (const [fx, fy, want] of checks) {
    const x = Math.floor(shot.width * fx);
    const y = Math.floor(shot.height * fy);
    const i = (y * shot.width + x) * 4;
    const got: Rgb = [shot.rgba[i] ?? 0, shot.rgba[i + 1] ?? 0, shot.rgba[i + 2] ?? 0];
    const where = `${await card.locator("header").innerText()} at ${fx},${fy}: ${got.join(",")}`;
    if ("is" in want) {
      assert.ok(near(got, want.is), `${where}, want ${want.is.join(",")}`);
    } else {
      assert.ok(!near(got, want.not), `${where}, must not be ${want.not.join(",")}`);
    }
  }
}

function near(a: Rgb, b: Rgb): boolean {
  return a.every((value, i) => Math.abs(value - (b[i] ?? 0)) <= 16);
}
