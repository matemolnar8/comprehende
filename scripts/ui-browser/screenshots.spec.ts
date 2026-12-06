/**
 * Golden screenshot regression tests for significant UI features (Linux Chromium baselines).
 * Update baselines on Linux with `pnpm test:ui --project=chromium --update-snapshots`.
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
  ({ browserName }) => browserName !== "chromium" || process.platform !== "linux",
  "golden screenshots are Linux Chromium baselines",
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
  await expect(page.getByRole("img", { name: "Architecture", exact: true })).toBeVisible();
  await expectShot(page, "markdown-guide-light.png");
});

test("images slider (light)", async ({ page }) => {
  await openThemed(page, group(MIXED_GROUP_IMAGES), "light");
  await expect(page.getByText("120 × 120 px").first()).toBeVisible();
  await expect(page.getByText("120 × 60 px").first()).toBeVisible();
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
  await expect(page.getByText("Last changed by a commit in this review.")).toBeVisible();
  await waitForCode(page, ".review-inspector diffs-container");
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

/** Pierre renders plain text synchronously and highlights in a Shiki worker; wait for every container's tokens. */
async function waitForCode(page: Page, selector = "diffs-container"): Promise<void> {
  await page.waitForFunction((sel) => {
    const containers = [...document.querySelectorAll(sel)];
    if (containers.length === 0) {
      return false;
    }
    return containers.every((host) => {
      const root = host.shadowRoot ?? host;
      if (root.querySelector("[data-line]") === null) {
        return false;
      }
      const styles = new Set<string>();
      for (const span of root.querySelectorAll("[data-line] span[style]")) {
        const style = span.getAttribute("style");
        if (style) {
          styles.add(style);
        }
        if (styles.size >= 2) {
          return true;
        }
      }
      return false;
    });
  }, selector);
}

async function expectShot(page: Page, name: string): Promise<void> {
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(async () => {
    const renderedImages = [...document.querySelectorAll("img")].filter((img) => {
      const style = getComputedStyle(img);
      return style.display !== "none" && style.visibility !== "hidden";
    });
    await Promise.all(
      renderedImages.map(async (img) => {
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
        if (img.naturalWidth === 0) {
          throw new Error(`image failed to load: ${img.alt || img.src}`);
        }
        await img.decode();
      }),
    );
  });
  await frames(page, 2);
  await expect(page).toHaveScreenshot(name);
}
