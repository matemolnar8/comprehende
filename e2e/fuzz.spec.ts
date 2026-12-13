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
import { buildExampleFixture } from "../scripts/build-fixture.ts";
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
import { PHONE, frames, group, serverUrl, test } from "./helpers.ts";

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
  await frames(page, 2);

  // 1. No horizontal page overflow.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow, `${label}: horizontal overflow ${overflow}px`).toBeLessThanOrEqual(1);

  // 2. Hash is always canonical (non-empty).
  const hash = await page.evaluate(() => window.location.hash);
  expect(hash.startsWith("#"), `${label}: missing hash (${hash})`).toBe(true);

  // 3. Every visible <img> loaded cleanly (naturalWidth > 0).
  const brokenImages = await page.evaluate(() =>
    [...document.querySelectorAll("img")]
      .filter((img) => {
        const style = getComputedStyle(img);
        return style.display !== "none" && style.visibility !== "hidden" && img.complete;
      })
      .filter((img) => img.naturalWidth === 0)
      .map((img) => img.alt || img.src),
  );
  expect(brokenImages, `${label}: broken images`).toEqual([]);

  // 4. No raw HTML tags leaked into rendered text outside <pre> / <code>.
  const leakedTags = await page.evaluate(() => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const found: string[] = [];
    for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
      const value = node.nodeValue ?? "";
      if (/<\/?[a-z][\w-]*[\s>]/i.test(value) && !node.parentElement?.closest("pre, code")) {
        found.push(value.slice(0, 60));
      }
    }
    return found;
  });
  expect(leakedTags, `${label}: leaked HTML tags`).toEqual([]);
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
      // Hash reload parity: reloading the current URL must land on the exact same hash cleanly.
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
    const built = await buildExampleFixture(work);
    await exportStaticSite({ cwd: built.repo.root, dataPath: built.dataPath, outDir });
    const site = await startStaticSite(outDir, 0);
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
