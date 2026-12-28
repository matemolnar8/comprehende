import { expect, test as base, type Page } from "@playwright/test";
import { collectRuntimeErrors } from "../src/test/runtime-errors.ts";

export const UI_TEST_URL_ENV = "UI_TEST_URL";
export const UI_TEST_REPO_ENV = "UI_TEST_REPO";
export const UI_TEST_DATA_ENV = "UI_TEST_DATA";

// Matches `THEME` in `global-setup.ts`.
export const THEME_BACKGROUND = "rgb(253, 246, 227)";

// Touch input, so the coarse-pointer styles apply.
export const PHONE = {
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
} as const;

/** Strict test fixture: fails automatically on uncaught page errors, console errors, or failed API/5xx responses. */
export const test = base.extend({
  page: async ({ page }, use) => {
    const failures = collectRuntimeErrors(page);
    await use(page);
    expect(failures, `Unexpected runtime errors:\n${failures.join("\n")}`).toEqual([]);
  },
});

export function serverUrl(): string {
  const url = process.env[UI_TEST_URL_ENV];
  if (url === undefined || url === "") {
    throw new Error(`${UI_TEST_URL_ENV} is not set; expected globalSetup to start the server`);
  }
  return url;
}

export function fixtureRepo(): { root: string; dataPath: string } {
  const root = process.env[UI_TEST_REPO_ENV];
  const dataPath = process.env[UI_TEST_DATA_ENV];
  if (root === undefined || root === "" || dataPath === undefined || dataPath === "") {
    throw new Error(
      `${UI_TEST_REPO_ENV}/${UI_TEST_DATA_ENV} not set; expected globalSetup to build the fixture`,
    );
  }
  return { root, dataPath };
}

export function group(id: string): string {
  return `#group/${encodeURIComponent(id)}`;
}

export async function open(page: Page, hash: string): Promise<void> {
  await page.goto(`${serverUrl()}/${hash}`);
  await page.locator('main[aria-busy="false"]').waitFor();
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
}

export function frames(page: Page, count: number): Promise<void> {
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

/** Pierre renders plain text synchronously and highlights in a Shiki worker; wait for every container's tokens. */
export async function waitForCode(page: Page, selector = "diffs-container"): Promise<void> {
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
