import type { Page } from "@playwright/test";

/** Collects uncaught page errors, console errors, and failed API or 5xx responses as they happen. */
export function collectRuntimeErrors(page: Page): string[] {
  const failures: string[] = [];
  page.on("pageerror", (error) => {
    failures.push(`pageerror: ${error.message}`);
  });
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      failures.push(`console.error: ${msg.text()}`);
    }
  });
  page.on("response", (res) => {
    const url = res.url();
    const status = res.status();
    if (status >= 500 || (status >= 400 && url.includes("/api/"))) {
      failures.push(`HTTP ${status} ${url}`);
    }
  });
  return failures;
}
