/**
 * Golden screenshot regression tests for significant UI features in Chromium.
 * Update baselines with `pnpm test:ui --project=chromium --update-snapshots`.
 */

import { expect, test, type Page } from "@playwright/test";
import {
  MIXED_GROUP_APP,
  MIXED_GROUP_GUIDE,
  MIXED_GROUP_IMAGES,
} from "../../src/test/covering-document.ts";
import { THEME_STORAGE_KEY, type ResolvedTheme } from "../../src/ui/lib/theme.ts";
import { PHONE, frames, group, open } from "./helpers.ts";

test.skip(
  ({ browserName }) => browserName !== "chromium",
  "golden screenshots are checked in Chromium",
);

test("overview (light)", async ({ page }) => {
  await openThemed(page, "#overview", "light");
  await expectShot(page, "overview-light.png");
});

test("group diff (dark)", async ({ page }) => {
  await openThemed(page, group(MIXED_GROUP_APP), "dark");
  await waitForCode(page);
  await expectShot(page, "group-diff-dark.png");
});

test("markdown guide (light)", async ({ page }) => {
  await openThemed(page, group(MIXED_GROUP_GUIDE), "light");
  await expect(page.locator("details summary", { hasText: "Why beta" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Taller shot", exact: true })).toBeVisible();
  await expectShot(page, "markdown-guide-light.png");
});

test("images slider (light)", async ({ page }) => {
  await openThemed(page, group(MIXED_GROUP_IMAGES), "light");
  await page.getByRole("button", { name: "Slider" }).first().click();
  await expect(page.getByRole("slider", { name: "Drag to compare" }).first()).toBeVisible();
  await expectShot(page, "images-slider-light.png");
});

test("inspector blame (dark)", async ({ page }) => {
  await openThemed(page, group(MIXED_GROUP_APP), "dark");
  await waitForCode(page);
  await page
    .getByRole("button", { name: /open file/i })
    .first()
    .click();
  await page.getByRole("button", { name: "Blame", exact: true }).click();
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  await expect(page.getByText("Last changed by a commit in this review.")).toBeVisible();
  await waitForCode(page);
  await expectShot(page, "inspector-blame-dark.png");
});

test("comments (light)", async ({ page }) => {
  await openThemed(page, group(MIXED_GROUP_APP), "light");
  await waitForCode(page);
  await page.getByRole("button", { name: /^Comment on .*· Why$/ }).click();
  const saved = "Check whether callers outside src/ still read alpha.";
  await page.keyboard.type(saved);
  await page.getByRole("button", { name: "Add comment" }).click();
  await expect(page.getByText(saved)).toBeVisible();
  await page.getByRole("button", { name: /^Comment on .*· What$/ }).click();
  const draft = "Should the end marker update live in its own group?";
  await page.keyboard.type(draft);
  await expect(page.locator("textarea").first()).toHaveValue(draft);
  await expectShot(page, "comments-light.png");
});

test.describe(() => {
  test.use(PHONE);

  test("mobile group (dark)", async ({ page }) => {
    await openThemed(page, group(MIXED_GROUP_APP), "dark");
    await waitForCode(page);
    await expectShot(page, "mobile-group-dark.png");
  });

  test("mobile groups sheet (dark)", async ({ page }) => {
    await openThemed(page, "#overview", "dark");
    await page.getByRole("button", { name: "Groups" }).click();
    await expect(page.getByRole("dialog", { name: "Groups" })).toBeVisible();
    await expectShot(page, "mobile-groups-sheet-dark.png");
  });
});

async function openThemed(page: Page, hash: string, theme: ResolvedTheme): Promise<void> {
  await page.emulateMedia({ colorScheme: theme });
  await page.addInitScript(
    ([key, value]) => {
      localStorage.setItem(key, value);
    },
    [THEME_STORAGE_KEY, theme] as const,
  );
  await open(page, hash);
}

/** Pierre highlights diffs and files in a worker; wait for at least one rendered code line. */
async function waitForCode(page: Page): Promise<void> {
  await page.locator("[data-line]").first().waitFor();
}

async function expectShot(page: Page, name: string): Promise<void> {
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(async () => {
    const visibleImages = [...document.querySelectorAll("img")].filter((img) => {
      const rect = img.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    });
    await Promise.all(
      visibleImages.map(async (img) => {
        if (!img.complete) {
          await new Promise<void>((resolve, reject) => {
            img.addEventListener("load", () => resolve(), { once: true });
            img.addEventListener(
              "error",
              () => reject(new Error(`image failed to load: ${img.alt || img.src}`)),
              { once: true },
            );
          });
        }
        await img.decode();
      }),
    );
  });
  await frames(page, 2);
  await expect(page).toHaveScreenshot(name);
}
