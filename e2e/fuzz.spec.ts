/**
 * Seeded UI state-machine fuzzer. Exercises random sequences of navigation, shortcuts,
 * inspector views, display toggles, and comments against both live `serve` and a frozen
 * `export` site, asserting universal invariants on every step.
 * Override the seed with `FUZZ_SEED=<int>` for deeper local exploration.
 */

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, type Page } from "@playwright/test";
import { exportStaticSite } from "../src/api/snapshot.ts";
import { startStaticSite } from "../src/server/http.ts";
import {
  MIXED_GROUP_APP,
  MIXED_GROUP_APP_TEST,
  MIXED_GROUP_GUIDE,
  MIXED_GROUP_IMAGES,
  MIXED_GROUP_LEGACY,
  MIXED_GROUP_MOVE,
  MIXED_GROUP_RELOCATIONS,
} from "../src/test/covering-document.ts";
import { PHONE, fixtureRepo, group, serverUrl, test } from "./helpers.ts";

const FUZZ_SEED = Number(process.env.FUZZ_SEED ?? 42);
const STEPS_DESKTOP = 24;
const STEPS_MOBILE = 14;

const ROUTES = [
  "#overview",
  group(MIXED_GROUP_APP),
  group(MIXED_GROUP_APP_TEST),
  group(MIXED_GROUP_GUIDE),
  group(MIXED_GROUP_IMAGES),
  group(MIXED_GROUP_LEGACY),
  group(MIXED_GROUP_MOVE),
  group(MIXED_GROUP_RELOCATIONS),
] as const;

/** Mulberry32 deterministic PRNG so CI runs stay reproducible under a fixed seed. */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rng: () => number, items: readonly T[]): T {
  const index = Math.floor(rng() * items.length);
  return items[index]!;
}

async function settleAndAssertInvariants(page: Page, label: string): Promise<void> {
  await page.locator('[aria-busy="false"]').first().waitFor();
  await expect(page.locator('[aria-busy="true"]'), `${label}: stuck aria-busy`).toHaveCount(0);

  const snapshot = await page.evaluate(
    () =>
      new Promise<{
        overflow: number;
        hash: string;
        brokenImages: string[];
        leakedTags: string[];
      }>((resolve, reject) => {
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            try {
              const overflow = document.documentElement.scrollWidth - window.innerWidth;
              const hash = window.location.hash;
              const brokenImages = [...document.querySelectorAll("img")]
                .filter((img) => {
                  const style = getComputedStyle(img);
                  return style.display !== "none" && style.visibility !== "hidden" && img.complete;
                })
                .filter((img) => img.naturalWidth === 0)
                .map((img) => img.alt || img.src);
              const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
              const leakedTags: string[] = [];
              for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
                const value = node.nodeValue ?? "";
                if (
                  /<\/?[a-z][\w-]*[\s>]/i.test(value) &&
                  !node.parentElement?.closest("pre, code")
                ) {
                  leakedTags.push(value.slice(0, 60));
                }
              }
              resolve({ overflow, hash, brokenImages, leakedTags });
            } catch (error) {
              reject(error);
            }
          }),
        );
      }),
  );

  expect(
    snapshot.overflow,
    `${label}: horizontal overflow ${snapshot.overflow}px`,
  ).toBeLessThanOrEqual(1);
  expect(snapshot.hash.startsWith("#"), `${label}: missing hash (${snapshot.hash})`).toBe(true);
  expect(snapshot.brokenImages, `${label}: broken images`).toEqual([]);
  expect(snapshot.leakedTags, `${label}: leaked HTML tags`).toEqual([]);
}

async function runFuzzWalk(opts: {
  page: Page;
  baseUrl: string;
  seed: number;
  steps: number;
  mobile: boolean;
}): Promise<void> {
  const { page, baseUrl, seed, steps, mobile } = opts;
  const rng = mulberry32(seed);
  await page.goto(`${baseUrl}/#overview`);
  await settleAndAssertInvariants(page, `seed=${seed} init`);

  for (let step = 0; step < steps; step += 1) {
    const roll = rng();
    let action = "";
    if (roll < 0.35) {
      const target = pick(rng, ROUTES);
      action = `goto ${target}`;
      await page.goto(`${baseUrl}/${target}`);
    } else if (roll < 0.55) {
      const key = pick(rng, ["]", "[", "o", "w", "s", "Escape"]);
      action = `key ${key}`;
      await page.keyboard.press(key);
    } else if (roll < 0.72) {
      const openFile = page.getByRole("button", { name: /open file/i }).first();
      if ((await openFile.count()) > 0 && (await openFile.isVisible())) {
        action = "open inspector";
        await openFile.click();
        const blame = page.getByRole("button", { name: "Blame", exact: true });
        if ((await blame.count()) > 0 && (await blame.isVisible()) && rng() < 0.5) {
          action = "open inspector + blame";
          await blame.click();
        }
      } else {
        action = "key ] (fallback)";
        await page.keyboard.press("]");
      }
    } else if (roll < 0.85) {
      if (mobile) {
        const groupsBtn = page.getByRole("button", { name: "Groups" }).first();
        if ((await groupsBtn.count()) > 0 && (await groupsBtn.isVisible())) {
          action = "mobile groups drawer open/close";
          await groupsBtn.click();
          await expect(page.getByRole("dialog", { name: "Groups" })).toBeVisible();
          await page.keyboard.press("Escape");
          await expect(page.getByRole("dialog", { name: "Groups" })).toBeHidden();
        }
      } else {
        const focusToggle = page
          .getByRole("button", { name: /Show whole hunk|Back to focus/i })
          .first();
        if ((await focusToggle.count()) > 0 && (await focusToggle.isVisible())) {
          action = "toggle focus bar";
          await focusToggle.click();
        } else {
          const commentBtn = page.getByRole("button", { name: /^Comment on / }).first();
          if ((await commentBtn.count()) > 0 && (await commentBtn.isVisible())) {
            action = "open/cancel comment";
            await commentBtn.click();
            await page.keyboard.press("Escape");
          }
        }
      }
    } else {
      const before = await page.evaluate(() => window.location.hash);
      action = `reload ${before}`;
      await page.reload();
      await page.locator('main[aria-busy="false"]').waitFor();
      const after = await page.evaluate(() => window.location.hash);
      expect(after, `seed=${seed} step=${step} reload hash drift`).toBe(before);
    }

    await settleAndAssertInvariants(page, `seed=${seed} step=${step} (${action})`);
  }
}

test("seeded UI state-machine fuzz on live serve (1440px)", async ({ page }) => {
  await runFuzzWalk({
    page,
    baseUrl: serverUrl(),
    seed: FUZZ_SEED,
    steps: STEPS_DESKTOP,
    mobile: false,
  });
});

test.describe("seeded UI state-machine fuzz (900px)", () => {
  test.use({ viewport: { width: 900, height: 900 } });

  test("holds layout and state invariants at 900px", async ({ page }) => {
    await runFuzzWalk({
      page,
      baseUrl: serverUrl(),
      seed: FUZZ_SEED + 1,
      steps: STEPS_DESKTOP,
      mobile: false,
    });
  });
});

test.describe("seeded UI state-machine fuzz (mobile 390px)", () => {
  test.use(PHONE);

  test("holds layout and drawer invariants on phone viewport", async ({ page }) => {
    await runFuzzWalk({
      page,
      baseUrl: serverUrl(),
      seed: FUZZ_SEED + 2,
      steps: STEPS_MOBILE,
      mobile: true,
    });
  });
});

test("seeded UI state-machine fuzz on exported static site (no git)", async ({ page }) => {
  const work = await mkdtemp(join(tmpdir(), "comprehende-fuzz-export-"));
  const outDir = join(work, "site");
  let close: (() => Promise<void>) | undefined;
  try {
    // Reuses the read-only global fixture (including its .comprehende theme; fuzz invariants are theme-insensitive).
    const fixture = fixtureRepo();
    await exportStaticSite({ cwd: fixture.root, dataPath: fixture.dataPath, outDir });
    const site = await startStaticSite(outDir);
    close = () =>
      new Promise<void>((resolve, reject) => {
        site.server.close((error) => (error ? reject(error) : resolve()));
        site.server.closeAllConnections();
      });
    await runFuzzWalk({
      page,
      baseUrl: site.url,
      seed: FUZZ_SEED + 3,
      steps: STEPS_MOBILE,
      mobile: false,
    });
  } finally {
    await close?.();
    await rm(work, { recursive: true, force: true });
  }
});
