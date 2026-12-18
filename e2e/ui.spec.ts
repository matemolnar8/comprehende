/**
 * `pnpm test:ui`: drives the fixture review in Chromium and checks DOM state and
 * computed style. Uses `*.spec.ts`, so Vitest's `*.test.ts` glob never needs a browser.
 * Pass `-g <regex>` to pick tests.
 */

import { expect, type Locator, type Page } from "@playwright/test";
import { FILES_PANE_RATIO_KEY, MIN_BRIEF_PX } from "../src/ui/lib/files-pane.ts";
import {
  MIXED_GROUP_APP,
  MIXED_GROUP_APP_TEST,
  MIXED_GROUP_GUIDE,
  MIXED_GROUP_IMAGES,
  MIXED_GROUP_LEGACY,
  MIXED_GROUP_MOVE,
} from "../src/test/covering-document.ts";
import { EXAMPLE_IMAGES, IMAGE_BASE_RGB, IMAGE_HEAD_RGB } from "../src/test/example-repo.ts";
import { decodePng } from "../src/test/png.ts";
import { PHONE, THEME_BACKGROUND, frames, group, open, test, waitForCode } from "./helpers.ts";

test("letter shortcuts work with Caps Lock on", async ({ page }) => {
  await open(page, group(MIXED_GROUP_APP));
  // A letter with no Shift held is what Caps Lock sends.
  const wrap = page.getByRole("button", { name: "Wrap", exact: true });
  const toggled = (await wrap.getAttribute("aria-pressed")) === "true" ? "false" : "true";
  await page.keyboard.press("W");
  await expect(wrap).toHaveAttribute("aria-pressed", toggled);
  await page.keyboard.press("O");
  await expect(page).toHaveURL(/#overview$/);
});

test("a held ] steps one group, not one per key repeat", async ({ page }) => {
  await open(page, group(MIXED_GROUP_APP));
  await page.keyboard.down("]");
  await page.keyboard.down("]");
  await page.keyboard.down("]");
  await page.keyboard.up("]");
  await expect(page).toHaveURL(new RegExp(`${group(MIXED_GROUP_APP_TEST)}$`));
  await frames(page, 2);
  expect(page.url()).toMatch(new RegExp(`${group(MIXED_GROUP_APP_TEST)}$`));
});

test("Enter held on a web citation opens one tab", async ({ page }) => {
  await page.addInitScript(() => {
    window.open = (url) => {
      const root = document.documentElement;
      root.dataset.opened = `${root.dataset.opened ?? ""} ${String(url)}`.trim();
      return null;
    };
  });
  await open(page, group(MIXED_GROUP_APP));
  await page.getByRole("link", { name: "#1" }).first().focus();
  await page.keyboard.down("Enter");
  await page.keyboard.down("Enter");
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await frames(page, 2);
  expect(await page.evaluate(() => document.documentElement.dataset.opened)).toBe(
    "https://example.com/issues/1",
  );
});

test("rendered Markdown shows HTML as elements and images as pictures", async ({ page }) => {
  await open(page, group(MIXED_GROUP_GUIDE));
  await expect(page.locator("details summary", { hasText: "Why beta" })).toBeVisible();
  // A block that renders as nothing shows its source as code. Anywhere else, a tag is a bug.
  const tagsAsText = await page.evaluate(() => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const found: string[] = [];
    for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
      if (
        /<\/?[a-z][\w-]*[\s>]/i.test(node.nodeValue ?? "") &&
        !node.parentElement?.closest("pre")
      ) {
        found.push(node.nodeValue ?? "");
      }
    }
    return found;
  });
  expect(tagsAsText).toEqual([]);
  // One image this change adds pixels to, one it leaves alone.
  for (const alt of ["Taller shot", "Architecture"]) {
    const image = page.getByRole("img", { name: alt, exact: true });
    await image.scrollIntoViewIfNeeded();
    await image.evaluate((img: HTMLImageElement) =>
      img.complete && img.naturalWidth > 0
        ? undefined
        : new Promise((resolve, reject) => {
            img.addEventListener("load", resolve, { once: true });
            img.addEventListener("error", () => reject(new Error(`${img.alt} failed`)));
          }),
    );
    expect(await image.evaluate((img) => img.closest("pre, code") === null)).toBe(true);
  }
});

test("image cards fit the larger image in each direction", async ({ page }) => {
  await open(page, group(MIXED_GROUP_IMAGES));
  for (const [path, size] of Object.entries(EXAMPLE_IMAGES)) {
    const width = Math.max(size.base[0], size.head[0]);
    const height = Math.max(size.base[1], size.head[1]);
    const card = imageCard(page, path);
    await card.scrollIntoViewIfNeeded();
    await expect(card.getByText(`${width} × ${height} px`)).toBeVisible();
    const box = await card.locator('img[alt="Head"]').boundingBox();
    if (box === null) {
      throw new Error(`${path} missing Head image bounding box`);
    }
    expect(Math.abs(box.width / box.height - width / height), `${path} stage ratio`).toBeLessThan(
      0.02,
    );
  }
});

test("the image slider never shows head pixels on the base side", async ({ page }) => {
  await open(page, group(MIXED_GROUP_IMAGES));
  await page.getByRole("button", { name: "Slider" }).first().click();
  const base = { is: IMAGE_BASE_RGB };
  const head = { is: IMAGE_HEAD_RGB };
  const notHead = { not: IMAGE_HEAD_RGB };
  // The base is half as tall as the head: its empty lower half must not show the head.
  await expectPixels(imageCard(page, "images/taller.png"), [
    [0.25, 0.25, base],
    [0.25, 0.75, notHead],
    [0.75, 0.75, head],
  ]);
  const wider = imageCard(page, "images/wider.png");
  await expectPixels(wider, [
    [0.25, 0.5, base],
    [0.75, 0.5, head],
  ]);
  // All base: the narrow base leaves the right half empty, and the head stays hidden.
  await wider.getByRole("slider", { name: "Drag to compare" }).focus();
  await page.keyboard.press("End");
  await expectPixels(wider, [
    [0.25, 0.5, base],
    [0.75, 0.5, notHead],
  ]);
  await expectPixels(imageCard(page, "images/smaller.png"), [
    [0.25, 0.5, base],
    [0.75, 0.5, head],
  ]);
});

test("focus ranges open on an added and on a deleted file", async ({ page }) => {
  await open(page, group(MIXED_GROUP_APP_TEST));
  await expect(page.getByText("The test fails when")).toBeVisible();
  await expect(page.getByText('if (name !== "beta")')).toBeVisible();
  await open(page, group(MIXED_GROUP_LEGACY));
  await expect(page.getByText("Both exports go with the file.")).toBeVisible();
  await expect(page.getByText("export const legacy = 1;")).toBeVisible();
});

test("line numbers stay aligned where they gain a digit", async ({ page }) => {
  await open(page, group(MIXED_GROUP_APP));
  // Pierre replaces the gutter DOM once Shiki finishes highlighting in a worker; wait for it
  // and fonts before measuring so no cell handle is detached mid-read.
  await waitForCode(page);
  await page.evaluate(() => document.fonts.ready);
  const hunk = page
    .locator("diffs-container")
    .filter({ has: page.locator('[data-column-number="100"]') });
  await hunk.locator('[data-column-number="101"]').first().scrollIntoViewIfNeeded();
  const cells = await hunk.evaluate((host) => {
    const root = host.shadowRoot ?? host;
    return ["99", "100", "101"].map((line) => {
      const el = root.querySelector<HTMLElement>(`[data-column-number="${line}"]`);
      if (el === null) {
        throw new Error(`missing line number cell ${line}`);
      }
      return {
        line,
        right: Math.round(el.getBoundingClientRect().right),
        fits: el.scrollWidth <= el.clientWidth,
      };
    });
  });
  expect(
    cells.every((cell) => cell.right > 0),
    JSON.stringify(cells),
  ).toBe(true);
  expect(new Set(cells.map((cell) => cell.right)).size, JSON.stringify(cells)).toBe(1);
  expect(
    cells.every((cell) => cell.fits),
    JSON.stringify(cells),
  ).toBe(true);
});

test("comments prompt switches between full and comments-only and sticks across reloads", async ({
  context,
  page,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await open(page, group(MIXED_GROUP_APP));
  await page.getByRole("button", { name: /^Comment on .*· Why$/ }).click();
  await page.keyboard.type("Keep the fallback path covered.");
  await page.getByRole("button", { name: "Add comment" }).click();

  await page.getByRole("button", { name: "Your comments: 1" }).click();
  const sheet = page.getByRole("dialog", { name: "Your comments" });
  const full = sheet.getByRole("button", { name: "Full", exact: true });
  const commentsOnly = sheet.getByRole("button", { name: "Comments only", exact: true });
  const send = sheet.getByRole("button", { name: "Send to agent with your comments" });
  await expect(full).toHaveAttribute("aria-pressed", "true");
  await expect(commentsOnly).toHaveAttribute("aria-pressed", "false");

  await sheet.getByRole("button", { name: "Prompt", exact: true }).click();
  const preview = sheet.locator("pre");
  await expect(preview).toContainText("I reviewed this git change");
  await expect(preview).toContainText("## Pin");
  await expect(preview).toContainText("Keep the fallback path covered.");

  await send.click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain("I reviewed this git change");
  const copiedFull = await page.evaluate(() => navigator.clipboard.readText());
  expect(copiedFull).toContain("## Pin");
  expect(copiedFull).toContain("Keep the fallback path covered.");

  await commentsOnly.click();
  await expect(full).toHaveAttribute("aria-pressed", "false");
  await expect(commentsOnly).toHaveAttribute("aria-pressed", "true");
  await expect(preview).not.toContainText("I reviewed this git change");
  await expect(preview).not.toContainText("## Pin");
  await expect(preview).not.toContainText("## Comments");
  await expect(preview).toContainText("### 1.");
  await expect(preview).toContainText("Keep the fallback path covered.");

  await send.click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toMatch(/^### 1\. /);
  const copiedOnly = await page.evaluate(() => navigator.clipboard.readText());
  expect(copiedOnly).not.toContain("I reviewed this git change");
  expect(copiedOnly).not.toContain("## Pin");
  expect(copiedOnly).not.toContain("## Comments");
  expect(copiedOnly).toContain("Keep the fallback path covered.");

  await page.reload();
  await expect(page.locator('[aria-busy="false"]').first()).toBeVisible();
  await page.getByRole("button", { name: "Your comments: 1" }).click();
  await expect(commentsOnly).toHaveAttribute("aria-pressed", "true");
  await sheet.getByRole("button", { name: "Prompt", exact: true }).click();
  await expect(preview).not.toContainText("I reviewed this git change");
  await expect(preview).toContainText("Keep the fallback path covered.");

  // Delete all uses a themed AlertDialog rather than window.confirm.
  await sheet.getByRole("button", { name: "Delete all", exact: true }).click();
  const confirmDialog = page.getByRole("alertdialog", { name: "Delete all comments?" });
  await expect(confirmDialog).toBeVisible();
  await confirmDialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(confirmDialog).toBeHidden();
  await expect(sheet.getByText("Keep the fallback path covered.", { exact: true })).toBeVisible();

  await sheet.getByRole("button", { name: "Delete all", exact: true }).click();
  await expect(confirmDialog).toBeVisible();
  await confirmDialog.getByRole("button", { name: "Delete all", exact: true }).click();
  await expect(confirmDialog).toBeHidden();
  await expect(sheet.getByText("No comments.")).toBeVisible();
});

test("comment composer controls stay within the composer box in a narrow brief", async ({
  page,
}) => {
  await open(page, group(MIXED_GROUP_APP));
  await page.getByRole("button", { name: /^Comment on .*· Contract$/ }).click();
  const composer = page.locator("[data-composer]");
  await expect(composer).toBeVisible();
  const overflow = await composer.evaluate((box) => {
    const bounds = box.getBoundingClientRect();
    const out: string[] = [];
    for (const el of box.querySelectorAll<HTMLElement>("kbd, button")) {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) {
        continue;
      }
      if (rect.left < bounds.left - 1 || rect.right > bounds.right + 1) {
        out.push(
          `${el.tagName}:${el.textContent?.trim() ?? ""} (${Math.round(rect.left)}..${Math.round(rect.right)} outside ${Math.round(bounds.left)}..${Math.round(bounds.right)})`,
        );
      }
    }
    return out;
  });
  expect(overflow).toEqual([]);
});

test("overview previews attention inline and jumps straight to the group attention", async ({
  page,
}) => {
  await open(page, "#overview");
  const toggle = page.getByRole("button", { name: "A contract to check" });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByText("A caller that compares against")).toBeHidden();

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText("A caller that compares against")).toBeVisible();

  await page.getByRole("link", { name: "Open in group" }).click();
  await expect(page).toHaveURL(new RegExp(`${group(MIXED_GROUP_APP)}$`));
  await expect(page.locator(`[data-claim="attention:${MIXED_GROUP_APP}"]`)).toHaveAttribute(
    "aria-current",
    "location",
  );
});

test("clicking a source citation in an Overview group summary stays on Overview instead of opening the group", async ({
  page,
}) => {
  await page.route("**/api/review.json", async (route) => {
    const response = await route.fetch();
    const json = (await response.json()) as {
      groups: { id: string; summary: string }[];
      document: { sources?: { id: string }[] };
    };
    const sourceId = json.document.sources?.[0]?.id;
    const appGroup = json.groups.find((g) => g.id === MIXED_GROUP_APP);
    if (sourceId !== undefined && appGroup !== undefined) {
      appGroup.summary = `${appGroup.summary} See [#1](source:${sourceId}).`;
    }
    await route.fulfill({ response, json });
  });

  await open(page, "#overview");
  const appRow = page.locator("main li").filter({ hasText: "App export" }).first();
  const cite = appRow.getByRole("link", { name: "#1" });
  await expect(cite).toBeVisible();
  const box = await cite.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await expect(page).toHaveURL(/#overview$/);
});

test("mark group viewed works from Overview mechanical rows and Group headers", async ({
  page,
}) => {
  await open(page, "#overview");
  const overviewToggle = page.getByRole("checkbox", { name: "Mark File move and copy as viewed" });
  await expect(overviewToggle).toHaveAttribute("aria-checked", "false");
  await overviewToggle.click();
  await expect(
    page.getByRole("checkbox", { name: "Mark File move and copy as not viewed" }),
  ).toHaveAttribute("aria-checked", "true");

  // Toggle back from Overview
  await page.getByRole("checkbox", { name: "Mark File move and copy as not viewed" }).click();
  await expect(
    page.getByRole("checkbox", { name: "Mark File move and copy as viewed" }),
  ).toHaveAttribute("aria-checked", "false");

  // Group header toggle marks every file in a multi-file group and toggles back cleanly.
  await open(page, group(MIXED_GROUP_MOVE));
  const groupToggle = page.getByRole("checkbox", { name: "Mark Moved block as viewed" });
  await expect(groupToggle).toHaveAttribute("aria-checked", "false");
  await groupToggle.click();
  await expect(
    page.getByRole("checkbox", { name: "Mark Moved block as not viewed" }),
  ).toHaveAttribute("aria-checked", "true");
  const fileCheckboxes = page.getByRole("checkbox", { name: "Viewed", exact: true });
  await expect(fileCheckboxes).toHaveCount(2);
  await expect(fileCheckboxes.nth(0)).toHaveAttribute("aria-checked", "true");
  await expect(fileCheckboxes.nth(1)).toHaveAttribute("aria-checked", "true");

  await page.getByRole("checkbox", { name: "Mark Moved block as not viewed" }).click();
  await expect(fileCheckboxes.nth(0)).toHaveAttribute("aria-checked", "false");
  await expect(fileCheckboxes.nth(1)).toHaveAttribute("aria-checked", "false");
});

test("files section resize handle drags, persists across reloads, adapts on short groups, and resets", async ({
  page,
}) => {
  // Intercept MIXED_GROUP_MOVE with a tall brief and 20 files before initial load.
  const manyPaths = Array.from(
    { length: 20 },
    (_, i) => `src/module-${String(i).padStart(2, "0")}.ts`,
  );
  await page.route("**/api/review.json", async (route) => {
    const response = await route.fetch();
    const json = (await response.json()) as {
      groups: {
        id: string;
        why?: string;
        summary: string;
        attention?: { kind: string; note: string };
        files: string[];
      }[];
    };
    const target = json.groups.find((g) => g.id === MIXED_GROUP_MOVE);
    if (target !== undefined) {
      target.why =
        "Long explanation of why this refactor exists across twenty modules, spanning multiple lines so the brief takes significant vertical space in the context column.";
      target.summary =
        "Moves shared helpers, updates every caller, and consolidates types across the module tree so the files list starts compact below the brief.";
      target.attention = {
        kind: "tradeoff",
        note: "Keeping the legacy re-export avoids breaking downstream callers during the transition, at the cost of carrying both entry points until the next major release.",
      };
      target.files = manyPaths;
    }
    await route.fulfill({ response, json });
  });
  await page.route(`**/api/hunks/${MIXED_GROUP_MOVE}.json`, async (route) => {
    const response = await route.fetch();
    const json = (await response.json()) as {
      files: {
        path: string;
        kind: string;
        status: string;
        hunks: { oldStart: number; oldLines: number; newStart: number; newLines: number }[];
        patch: string;
        complete: boolean;
      }[];
    };
    const template = json.files[0]!;
    json.files = manyPaths.map((path) => ({ ...template, path }));
    await route.fulfill({ response, json });
  });

  // Non-overflowing multi-file group shows no dead resize handle at 1440×900.
  await open(page, group(MIXED_GROUP_IMAGES));
  const handle = page.getByRole("separator", { name: "Resize files section" });
  await expect(handle).toHaveCount(0);

  // Shrinking viewport height so the same group overflows makes the handle appear automatically.
  await page.setViewportSize({ width: 1440, height: 460 });
  await expect(handle).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(handle).toHaveCount(0);

  // Malformed localStorage falls back cleanly to auto sizing without errors.
  await page.evaluate((key) => localStorage.setItem(key, "not-a-number"), FILES_PANE_RATIO_KEY);
  await open(page, group(MIXED_GROUP_MOVE));
  await expect(handle).toBeVisible();

  const filesNav = page.locator("aside nav");
  const briefPane = page.locator("aside .overflow-y-auto").first();
  const initialFilesHeight = (await filesNav.boundingBox())!.height;
  const initialBriefHeight = (await briefPane.boundingBox())!.height;
  expect(initialFilesHeight).toBeGreaterThanOrEqual(120);

  // Drag handle upward by 240px: files grows, brief shrinks and scrolls.
  const handleBox = (await handle.boundingBox())!;
  const centerX = handleBox.x + handleBox.width / 2;
  const centerY = handleBox.y + handleBox.height / 2;
  await page.mouse.move(centerX, centerY);
  await page.mouse.down();
  await page.mouse.move(centerX, centerY - 240, { steps: 8 });
  await page.mouse.up();
  await frames(page, 2);

  const expandedFilesHeight = (await filesNav.boundingBox())!.height;
  const shrunkBriefHeight = (await briefPane.boundingBox())!.height;
  expect(expandedFilesHeight).toBeGreaterThan(initialFilesHeight + 180);
  expect(shrunkBriefHeight).toBeLessThan(initialBriefHeight - 180);
  expect(shrunkBriefHeight).toBeGreaterThanOrEqual(MIN_BRIEF_PX - 2);
  const briefScrollable = await briefPane.evaluate((el) => el.scrollHeight > el.clientHeight);
  expect(briefScrollable).toBe(true);

  const stored = await page.evaluate((key) => localStorage.getItem(key), FILES_PANE_RATIO_KEY);
  expect(stored).not.toBeNull();

  // Persists across reload.
  await page.reload();
  await expect(page.locator('[aria-busy="false"]').first()).toBeVisible();
  await expect(handle).toBeVisible();
  const reloadedFilesHeight = (await filesNav.boundingBox())!.height;
  expect(Math.abs(reloadedFilesHeight - expandedFilesHeight)).toBeLessThanOrEqual(4);

  // Visiting a short 3-file group does not stretch it to the persisted height, and returning restores it.
  await open(page, group(MIXED_GROUP_IMAGES));
  await expect(handle).toHaveCount(0);
  const shortFilesHeight = (await filesNav.boundingBox())!.height;
  expect(shortFilesHeight).toBeLessThan(expandedFilesHeight - 100);

  await open(page, group(MIXED_GROUP_MOVE));
  await expect(handle).toBeVisible();
  const returnedFilesHeight = (await filesNav.boundingBox())!.height;
  expect(Math.abs(returnedFilesHeight - expandedFilesHeight)).toBeLessThanOrEqual(4);

  // Double-click resets to automatic height and clears localStorage.
  await handle.dblclick();
  await frames(page, 2);
  const resetFilesHeight = (await filesNav.boundingBox())!.height;
  expect(Math.abs(resetFilesHeight - initialFilesHeight)).toBeLessThanOrEqual(4);
  expect(await page.evaluate((key) => localStorage.getItem(key), FILES_PANE_RATIO_KEY)).toBeNull();

  // Drag up then drag all the way back down to the bottom stop clears localStorage back to auto.
  const resetHandleBox = (await handle.boundingBox())!;
  const rx = resetHandleBox.x + resetHandleBox.width / 2;
  const ry = resetHandleBox.y + resetHandleBox.height / 2;
  await page.mouse.move(rx, ry);
  await page.mouse.down();
  await page.mouse.move(rx, ry - 180, { steps: 6 });
  await page.mouse.up();
  await frames(page, 1);
  expect(
    await page.evaluate((key) => localStorage.getItem(key), FILES_PANE_RATIO_KEY),
  ).not.toBeNull();

  const liftedBox = (await handle.boundingBox())!;
  const lx = liftedBox.x + liftedBox.width / 2;
  const ly = liftedBox.y + liftedBox.height / 2;
  await page.mouse.move(lx, ly);
  await page.mouse.down();
  await page.mouse.move(lx, ly + 300, { steps: 6 });
  await page.mouse.up();
  await frames(page, 2);
  expect(await page.evaluate((key) => localStorage.getItem(key), FILES_PANE_RATIO_KEY)).toBeNull();
  expect(Math.abs((await filesNav.boundingBox())!.height - initialFilesHeight)).toBeLessThanOrEqual(
    4,
  );

  // Keyboard resize: ArrowUp grows, End jumps to max while keeping brief >= MIN_BRIEF_PX, Enter resets.
  await handle.focus();
  const minVal = Number(await handle.getAttribute("aria-valuemin"));
  const maxVal = Number(await handle.getAttribute("aria-valuemax"));
  expect(maxVal).toBeGreaterThan(minVal);

  await page.keyboard.press("ArrowUp");
  await frames(page, 1);
  const afterUp = Number(await handle.getAttribute("aria-valuenow"));
  expect(afterUp).toBeGreaterThan(minVal);

  await page.keyboard.press("End");
  await frames(page, 1);
  expect(Number(await handle.getAttribute("aria-valuenow"))).toBe(maxVal);
  expect((await briefPane.boundingBox())!.height).toBeGreaterThanOrEqual(MIN_BRIEF_PX - 2);

  await page.keyboard.press("ArrowDown");
  await frames(page, 1);
  expect(Number(await handle.getAttribute("aria-valuenow"))).toBeLessThan(maxVal);

  await page.keyboard.press("Enter");
  await frames(page, 1);
  expect(Number(await handle.getAttribute("aria-valuenow"))).toBe(minVal);
  expect(await page.evaluate((key) => localStorage.getItem(key), FILES_PANE_RATIO_KEY)).toBeNull();

  // No horizontal overflow after resizing.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});

test.describe("900px viewport layout", () => {
  test.use({ viewport: { width: 900, height: 900 } });

  test("overview, code group, and markdown group have no horizontal overflow at 900px", async ({
    page,
  }) => {
    for (const hash of ["#overview", group(MIXED_GROUP_APP), group(MIXED_GROUP_GUIDE)]) {
      await open(page, hash);
      await frames(page, 2);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, `${hash} horizontal overflow at 900px`).toBeLessThanOrEqual(1);
    }
  });
});

test.describe(() => {
  test.use(PHONE);

  test("text fields are at least 16px on a touch screen", async ({ page }) => {
    await open(page, group(MIXED_GROUP_APP));
    await page.getByRole("button", { name: /^Comment on .*· Why$/ }).click();
    await expect(page.locator("textarea").first()).toBeVisible();
    // iOS Safari zooms the page into a focused field whose text is under 16px.
    const sizes = await page.evaluate(() =>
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
    expect(sizes.length).toBeGreaterThan(0);
    expect(sizes.filter((size) => size.px < 16)).toEqual([]);
  });

  test("the phone Groups sheet opens, picks a group, and closes", async ({ page }) => {
    await open(page, "#overview");
    const sheet = page.getByRole("dialog", { name: "Groups" });
    await page.getByRole("button", { name: "Groups" }).click();
    await expect(sheet).toBeVisible();
    await sheet.getByText("Remove legacy").click();
    await expect(sheet).toBeHidden();
    await expect(page).toHaveURL(new RegExp(`${group(MIXED_GROUP_LEGACY)}$`));
    await page.getByRole("button", { name: "Groups" }).click();
    await expect(sheet).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
  });

  test("overview attention toggle and group viewed toggle keep 44px phone tap targets without overlapping titles", async ({
    page,
  }) => {
    await open(page, "#overview");
    const appRow = page.locator("li").filter({ hasText: "App export" }).first();
    const appLink = appRow.getByRole("link", { name: "App export" });
    const attention = page.getByRole("button", { name: "A contract to check" });
    const mechRow = page.locator("li").filter({ hasText: "File move and copy" }).first();
    const mechLink = mechRow.getByRole("link", { name: "File move and copy" });
    const viewed = page.getByRole("checkbox", { name: "Mark File move and copy as viewed" });

    const [appLinkBox, attentionBox, mechLinkBox, viewedBox] = await Promise.all([
      appLink.boundingBox(),
      attention.boundingBox(),
      mechLink.boundingBox(),
      viewed.boundingBox(),
    ]);
    expect(attentionBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(viewedBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(appLinkBox).not.toBeNull();
    expect(attentionBox).not.toBeNull();
    expect(mechLinkBox).not.toBeNull();
    expect(viewedBox).not.toBeNull();
    const overlaps = (
      a: { x: number; y: number; width: number; height: number },
      b: { x: number; y: number; width: number; height: number },
    ) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
    expect(overlaps(appLinkBox!, attentionBox!)).toBe(false);
    expect(overlaps(mechLinkBox!, viewedBox!)).toBe(false);

    // Clicking the Overview row summary text still opens the group via the stretched link.
    const summaryBox = await appRow.getByText("changes name from alpha to beta").boundingBox();
    expect(summaryBox).not.toBeNull();
    await page.mouse.click(
      summaryBox!.x + summaryBox!.width / 2,
      summaryBox!.y + summaryBox!.height / 2,
    );
    await expect(page).toHaveURL(new RegExp(`${group(MIXED_GROUP_APP)}$`));
  });
});

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test.describe(() => {
    test.use({ reducedMotion });

    test(`the project theme paints from the first frame (${reducedMotion} motion)`, async ({
      page,
    }) => {
      // A mutation callback runs after the task that commits the review, before any paint. A
      // background that is not the theme's by then flashes the built-in colours.
      await page.addInitScript(() => {
        const seen = new Set<string>();
        new MutationObserver(() => {
          if (document.querySelector("[aria-busy]") !== null) {
            seen.add(getComputedStyle(document.body).backgroundColor);
            document.documentElement.dataset.paints = [...seen].join("|");
          }
        }).observe(document, { childList: true, subtree: true });
      });
      await open(page, "#overview");
      expect(await page.evaluate(() => document.documentElement.dataset.paints)).toBe(
        THEME_BACKGROUND,
      );
    });
  });
}

function imageCard(page: Page, path: string): Locator {
  return page.locator("article").filter({ hasText: path.slice(path.lastIndexOf("/")) });
}

type Rgb = readonly [number, number, number];
type PixelCheck = readonly [x: number, y: number, want: { is: Rgb } | { not: Rgb }];

/** Reads pixels of the card's image frame at fractions of its size, after the images load. */
async function expectPixels(card: Locator, checks: readonly PixelCheck[]): Promise<void> {
  const frame = card.locator('img[alt="Base"]').locator("xpath=../..");
  await card.scrollIntoViewIfNeeded();
  for (const alt of ["Base", "Head"]) {
    await card.locator(`img[alt="${alt}"]`).evaluate((img: HTMLImageElement) => img.decode());
  }
  const shot = decodePng(await frame.screenshot({ animations: "disabled" }));
  for (const [fx, fy, want] of checks) {
    const x = Math.floor(shot.width * fx);
    const y = Math.floor(shot.height * fy);
    const i = (y * shot.width + x) * 4;
    const got: Rgb = [shot.rgba[i] ?? 0, shot.rgba[i + 1] ?? 0, shot.rgba[i + 2] ?? 0];
    const where = `${await card.locator("header").innerText()} at ${fx},${fy}: ${got.join(",")}`;
    if ("is" in want) {
      expect(near(got, want.is), `${where}, want ${want.is.join(",")}`).toBe(true);
    } else {
      expect(near(got, want.not), `${where}, must not be ${want.not.join(",")}`).toBe(false);
    }
  }
}

function near(a: Rgb, b: Rgb): boolean {
  return a.every((value, i) => Math.abs(value - (b[i] ?? 0)) <= 16);
}
