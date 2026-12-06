import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./scripts/ui-browser",
  testMatch: "**/*.spec.ts",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  globalSetup: "./scripts/ui-browser/global-setup.ts",
  use: {
    viewport: { width: 1440, height: 900 },
    reducedMotion: "reduce",
    actionTimeout: 5000,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    { name: "webkit", use: { browserName: "webkit" } },
  ],
});
