import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./scripts/ui-browser",
  testMatch: "**/*.spec.ts",
  // Tests stay read-only against the shared fixture server.
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  globalSetup: "./scripts/ui-browser/global-setup.ts",
  snapshotPathTemplate: "{testDir}/__screenshots__/{arg}.png",
  expect: {
    toHaveScreenshot: {
      animations: "disabled",
      maxDiffPixelRatio: 0.01,
    },
  },
  use: {
    viewport: { width: 1440, height: 900 },
    locale: "en-US",
    timezoneId: "UTC",
    reducedMotion: "reduce",
    actionTimeout: 5000,
    navigationTimeout: 5000,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    { name: "webkit", use: { browserName: "webkit" } },
  ],
});
