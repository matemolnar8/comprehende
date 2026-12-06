import { expect, type Page } from "@playwright/test";

export const UI_TEST_URL_ENV = "UI_TEST_URL";

// Matches `THEME` in `global-setup.ts`.
export const THEME_BACKGROUND = "rgb(253, 246, 227)";

// Touch input, so the coarse-pointer styles apply.
export const PHONE = {
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
} as const;

export function serverUrl(): string {
  const url = process.env[UI_TEST_URL_ENV];
  if (url === undefined || url === "") {
    throw new Error(`${UI_TEST_URL_ENV} is not set; expected globalSetup to start the server`);
  }
  return url;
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
