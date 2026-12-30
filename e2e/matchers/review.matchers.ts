import { expect as baseExpect } from "@playwright/test";
import { frames, groupHashPattern } from "../fixtures.ts";
import type { GroupPage } from "../pages/group.page.ts";
import type { OverviewGroupRowComponent } from "../pages/overview.page.ts";
import type { ReviewAppPage } from "../pages/review-app.page.ts";
import { runExpectation, runReversibleExpectation } from "./runner.ts";

function findLeakedHtmlTags(allowInside: string): string[] {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const found: string[] = [];
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const value = node.nodeValue ?? "";
    if (/<\/?[a-z][\w-]*[\s>]/i.test(value) && !node.parentElement?.closest(allowInside)) {
      found.push(value.slice(0, 60));
    }
  }
  return found;
}

export const reviewExpect = baseExpect.extend({
  async toHaveNoHorizontalOverflow(review: ReviewAppPage, maxPx = 1) {
    return runExpectation(this, "toHaveNoHorizontalOverflow", async () => {
      await frames(review.page, 2);
      const overflow = await review.page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      baseExpect(
        overflow,
        `Expected horizontal overflow <= ${maxPx}px, got ${overflow}px`,
      ).toBeLessThanOrEqual(maxPx);
    });
  },

  async toHaveNoLeakedHtmlTags(review: ReviewAppPage) {
    return runExpectation(this, "toHaveNoLeakedHtmlTags", async () => {
      const leaked = await review.page.evaluate(findLeakedHtmlTags, "pre");
      baseExpect(leaked, `Unexpected raw HTML tags rendered as text`).toEqual([]);
    });
  },

  async toHoldLayoutInvariants(review: ReviewAppPage, label = "review page") {
    return runExpectation(this, "toHoldLayoutInvariants", async (timeout) => {
      await review.page.locator('[aria-busy="false"]').first().waitFor({ timeout });
      await baseExpect(
        review.page.locator('[aria-busy="true"]'),
        `${label}: stuck aria-busy`,
      ).toHaveCount(0, { timeout });
      await frames(review.page, 2);

      const overflow = await review.page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      baseExpect(overflow, `${label}: horizontal overflow ${overflow}px`).toBeLessThanOrEqual(1);

      const hash = await review.currentHash();
      baseExpect(hash.startsWith("#"), `${label}: missing hash (${hash})`).toBe(true);

      const brokenImages = await review.page.evaluate(() =>
        [...document.querySelectorAll("img")]
          .filter((img) => {
            const style = getComputedStyle(img);
            return style.display !== "none" && style.visibility !== "hidden" && img.complete;
          })
          .filter((img) => img.naturalWidth === 0)
          .map((img) => img.alt || img.src),
      );
      baseExpect(brokenImages, `${label}: broken images`).toEqual([]);

      const leakedTags = await review.page.evaluate(findLeakedHtmlTags, "pre, code");
      baseExpect(leakedTags, `${label}: leaked HTML tags`).toEqual([]);
    });
  },

  async toHaveTouchSafeInputs(review: ReviewAppPage, minPx = 16) {
    return runExpectation(this, "toHaveTouchSafeInputs", async () => {
      const sizes = await review.page.evaluate(() =>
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
      baseExpect(sizes.length, "Expected at least one text input on screen").toBeGreaterThan(0);
      baseExpect(
        sizes.filter((size) => size.px < minPx),
        `Text fields under ${minPx}px trigger iOS Safari auto-zoom`,
      ).toEqual([]);
    });
  },

  async toHaveGoldenScreenshot(review: ReviewAppPage, name: string) {
    return runExpectation(this, "toHaveGoldenScreenshot", async (timeout) => {
      const { page } = review;
      await baseExpect(page.locator('[aria-busy="true"]')).toHaveCount(0, { timeout });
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
      await baseExpect(page).toHaveScreenshot(
        name,
        timeout === undefined ? undefined : { timeout },
      );
    });
  },

  async toShowExpandedAttention(
    row: OverviewGroupRowComponent,
    toggleLabel: string,
    noteSubstring: string,
  ) {
    return runReversibleExpectation(this, "toShowExpandedAttention", {
      positive: async (timeout) => {
        await baseExpect(row.attentionToggle(toggleLabel)).toHaveAttribute(
          "aria-expanded",
          "true",
          {
            timeout,
          },
        );
        await baseExpect(row.root.getByText(noteSubstring)).toBeVisible({ timeout });
      },
      negative: async (timeout) => {
        await baseExpect(row.attentionToggle(toggleLabel)).toHaveAttribute(
          "aria-expanded",
          "false",
          { timeout },
        );
        // Page-wide check ensures the note isn't leaked anywhere else on Overview when collapsed.
        await baseExpect(row.page.getByText(noteSubstring)).toBeHidden({ timeout });
      },
    });
  },

  async toFocusAttention(group: GroupPage, groupId: string) {
    return runExpectation(this, "toFocusAttention", async (timeout) => {
      await baseExpect(group.page).toHaveURL(groupHashPattern(groupId), { timeout });
      await baseExpect(group.brief.attentionClaim(groupId)).toHaveAttribute(
        "aria-current",
        "location",
        { timeout },
      );
    });
  },
});
