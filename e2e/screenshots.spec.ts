/**
 * Golden screenshot regression tests for significant UI features (Linux Chromium baselines).
 * Update baselines on Linux with `pnpm test:ui --update-snapshots`.
 */

import {
  MIXED_GROUP_APP,
  MIXED_GROUP_GUIDE,
  MIXED_GROUP_IMAGES,
} from "../src/test/covering-document.ts";
import { expect } from "./expect.ts";
import { PHONE, test } from "./fixtures.ts";
import { GroupPage } from "./pages/group.page.ts";
import { OverviewPage } from "./pages/overview.page.ts";

test.skip(process.platform !== "linux", "golden screenshots are Linux Chromium baselines");

test("overview (light)", async ({ page }) => {
  const overview = await OverviewPage.openThemed(page, "light");
  await expect(overview).toHaveGoldenScreenshot("overview-light.png");
});

test("group diff (dark)", async ({ page }) => {
  const group = await GroupPage.openThemed(page, MIXED_GROUP_APP, "dark");
  await group.waitForCode();
  await expect(group).toHaveGoldenScreenshot("group-diff-dark.png");
});

test("markdown guide (light)", async ({ page }) => {
  const group = await GroupPage.openThemed(page, MIXED_GROUP_GUIDE, "light");
  const guide = group.markdownFiles.named("docs/guide.md");
  await expect(guide.detailsSummary("Why beta")).toBeVisible();
  await expect(guide.inlineImage("Taller shot")).toBeVisible();
  await expect(guide.inlineImage("Architecture")).toBeVisible();
  await expect(group).toHaveGoldenScreenshot("markdown-guide-light.png");
});

test("images slider (light)", async ({ page }) => {
  const group = await GroupPage.openThemed(page, MIXED_GROUP_IMAGES, "light");
  await expect(page.getByText("120 × 120 px").first()).toBeVisible();
  await expect(page.getByText("120 × 60 px").first()).toBeVisible();
  await group.imageFiles.first.switchCompareMode("Slider");
  await expect(group.imageFiles.first.slider).toBeVisible();
  await expect(group).toHaveGoldenScreenshot("images-slider-light.png");
});

test("inspector blame (dark)", async ({ page }) => {
  const group = await GroupPage.openThemed(page, MIXED_GROUP_APP, "dark");
  await group.waitForCode();
  await group.files.first.openInInspector();
  await group.inspector.switchMode("Blame");
  await expect(group.inspector.inReviewNotice).toBeVisible();
  await group.inspector.waitForCode();
  await expect(group).toHaveGoldenScreenshot("inspector-blame-dark.png");
});

test("comments (light)", async ({ page }) => {
  const group = await GroupPage.openThemed(page, MIXED_GROUP_APP, "light");
  await group.waitForCode();

  const saved = "Check whether callers outside src/ still read alpha.";
  await group.brief.addCommentOn("Why", saved);
  await expect(page.getByText(saved)).toBeVisible();

  const draft = "Should the end marker update live in its own group?";
  await group.brief.startCommentOn("What");
  await group.composer.type(draft);
  await expect(group.composer.textarea).toHaveValue(draft);
  await expect(group).toHaveGoldenScreenshot("comments-light.png");
});

test.describe(() => {
  test.use(PHONE);

  test("mobile group (dark)", async ({ page }) => {
    const group = await GroupPage.openThemed(page, MIXED_GROUP_APP, "dark");
    await group.waitForCode();
    await expect(group).toHaveGoldenScreenshot("mobile-group-dark.png");
  });

  test("mobile groups sheet (dark)", async ({ page }) => {
    const overview = await OverviewPage.openThemed(page, "dark");
    await overview.mobile.openGroups();
    await expect(overview.mobile.groupsSheet).toBeVisible();
    await expect(overview).toHaveGoldenScreenshot("mobile-groups-sheet-dark.png");
  });
});
