/**
 * Seeded UI state-machine fuzzer. Exercises random sequences of navigation, shortcuts,
 * inspector views, display toggles, and comments against both live `serve` and a frozen
 * `export` site, asserting universal invariants on every step.
 * Override the seed with `FUZZ_SEED=<int>` for deeper local exploration.
 */

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Page } from "@playwright/test";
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
import { expect } from "./expect.ts";
import { PHONE, groupHash, serverUrl, test } from "./fixtures.ts";
import { GroupPage } from "./pages/group.page.ts";
import { ReviewAppPage } from "./pages/review-app.page.ts";

const FUZZ_SEED = Number(process.env.FUZZ_SEED ?? 42);
const STEPS_DESKTOP = 24;
const STEPS_MOBILE = 14;

const ROUTES = [
  "#overview",
  groupHash(MIXED_GROUP_APP),
  groupHash(MIXED_GROUP_APP_TEST),
  groupHash(MIXED_GROUP_GUIDE),
  groupHash(MIXED_GROUP_IMAGES),
  groupHash(MIXED_GROUP_LEGACY),
  groupHash(MIXED_GROUP_MOVE),
  groupHash(MIXED_GROUP_RELOCATIONS),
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

async function runFuzzWalk(opts: {
  page: Page;
  baseUrl: string;
  seed: number;
  steps: number;
  mobile: boolean;
}): Promise<void> {
  const { page, baseUrl, seed, steps, mobile } = opts;
  const rng = mulberry32(seed);
  const app = new ReviewAppPage(page, { baseUrl });
  const group = new GroupPage(page, { baseUrl });
  // Navigate without pre-waiting on aria-busy so `toHoldLayoutInvariants` reports the seed/step label on stuck loads.
  await app.gotoOverview({ waitUntilReady: false });
  await expect(app).toHoldLayoutInvariants(`seed=${seed} init`);

  for (let step = 0; step < steps; step += 1) {
    const roll = rng();
    let action = "";
    if (roll < 0.35) {
      const target = pick(rng, ROUTES);
      action = `goto ${target}`;
      await app.gotoHash(target, { waitUntilReady: false });
    } else if (roll < 0.55) {
      const key = pick(rng, ["]", "[", "o", "w", "s", "Escape"]);
      action = `key ${key}`;
      await app.pressKey(key);
    } else if (roll < 0.72) {
      const openFile = group.files.first.openFileButton;
      if ((await openFile.count()) > 0 && (await openFile.isVisible())) {
        action = "open inspector";
        await group.files.first.openInInspector();
        const blame = app.inspector.blameModeButton;
        if ((await blame.count()) > 0 && (await blame.isVisible()) && rng() < 0.5) {
          action = "open inspector + blame";
          await app.inspector.switchMode("Blame");
        }
      } else {
        action = "key ] (fallback)";
        await app.pressKey("]");
      }
    } else if (roll < 0.85) {
      if (mobile) {
        const groupsBtn = app.mobile.groupsButton;
        if ((await groupsBtn.count()) > 0 && (await groupsBtn.isVisible())) {
          action = "mobile groups drawer open/close";
          await app.mobile.openGroups();
          await expect(app.mobile.groupsSheet).toBeVisible();
          await app.mobile.closeGroups();
          await expect(app.mobile.groupsSheet).toBeHidden();
        }
      } else if (
        (await group.firstFocusToggle.count()) > 0 &&
        (await group.firstFocusToggle.isVisible())
      ) {
        action = "toggle focus bar";
        await group.toggleFirstFocusBar();
      } else if (
        (await group.firstCommentButton.count()) > 0 &&
        (await group.firstCommentButton.isVisible())
      ) {
        action = "open/cancel comment";
        await group.openAndCancelFirstComment();
      }
    } else {
      const before = await app.currentHash();
      action = `reload ${before}`;
      await app.reload({ waitUntilReady: false });
      await page.locator('main[aria-busy="false"]').waitFor();
      const after = await app.currentHash();
      expect(after, `seed=${seed} step=${step} reload hash drift`).toBe(before);
    }

    await expect(app).toHoldLayoutInvariants(`seed=${seed} step=${step} (${action})`);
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
