/**
 * `pnpm test:ui`: drives the fixture review in Chromium and checks DOM state and
 * computed style. Uses `*.spec.ts`, so Vitest's `*.test.ts` glob never needs a browser.
 * Pass `-g <regex>` to pick tests.
 */

import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { expect, test as baseTest, type Locator, type Page } from "@playwright/test";
import { buildExampleFixture } from "../scripts/build-fixture.ts";
import { exportStaticSite } from "../src/api/snapshot.ts";
import type { ApiBlame, ApiReview } from "../src/api/types.ts";
import { cmdIndex, cmdRefresh } from "../src/cli/commands.ts";
import { git } from "../src/git/exec.ts";
import { startServer } from "../src/server/http.ts";
import { FILES_PANE_RATIO_KEY, MIN_BRIEF_PX } from "../src/ui/lib/files-pane.ts";
import {
  MIXED_GROUP_APP,
  MIXED_GROUP_APP_TEST,
  MIXED_GROUP_DOCS,
  MIXED_GROUP_GUIDE,
  MIXED_GROUP_IMAGES,
  MIXED_GROUP_LEGACY,
  MIXED_GROUP_MOVE,
  writeCoveringDocument,
} from "../src/test/covering-document.ts";
import { EXAMPLE_IMAGES, IMAGE_BASE_RGB, IMAGE_HEAD_RGB } from "../src/test/example-repo.ts";
import { commitRepo, initEmptyRepo, writeRepoFiles } from "../src/test/init-repo.ts";
import { decodePng, encodePng } from "../src/test/png.ts";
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

test("rendered Markdown allows commenting on blocks, table rows, code lines, and stays consistent with Source view", async ({
  page,
}) => {
  const oldMd = [
    "# Example",
    "",
    "First line of old intro",
    "second line of old intro.",
    "",
    "- Keep item one",
    "- Old item two",
    "",
    "| Command | Effect |",
    "| --- | --- |",
    "| serve | Starts UI |",
    "| export | Writes old site |",
    "",
    "```ts",
    "const stable = 1;",
    "const mode = 'old';",
    "```",
  ].join("\n");
  const newMd = [
    "# Example",
    "",
    "First line of new intro",
    "second line of new intro.",
    "",
    "- Keep item one",
    "- New item two",
    "",
    "| Command | Effect |",
    "| --- | --- |",
    "| serve | Starts UI |",
    "| export | Writes static site |",
    "",
    "```ts",
    "const stable = 1;",
    "const mode = 'new';",
    "```",
    "",
    "```sh",
    "pnpm build",
    "pnpm test",
    "```",
  ].join("\n");

  const diffBody = [
    " # Example",
    " ",
    "-First line of old intro",
    "-second line of old intro.",
    "+First line of new intro",
    "+second line of new intro.",
    " ",
    " - Keep item one",
    "-- Old item two",
    "+- New item two",
    " ",
    " | Command | Effect |",
    " | --- | --- |",
    " | serve | Starts UI |",
    "-| export | Writes old site |",
    "+| export | Writes static site |",
    " ",
    " ```ts",
    " const stable = 1;",
    "-const mode = 'old';",
    "+const mode = 'new';",
    " ```",
    "+",
    "+```sh",
    "+pnpm build",
    "+pnpm test",
    "+```",
  ];
  let oldNum = 1;
  let newNum = 1;
  const lines = diffBody.map((raw) => {
    const text = raw.slice(1);
    if (raw.startsWith("+"))
      return { kind: "add" as const, oldNumber: null, newNumber: newNum++, text };
    if (raw.startsWith("-"))
      return { kind: "del" as const, oldNumber: oldNum++, newNumber: null, text };
    return { kind: "ctx" as const, oldNumber: oldNum++, newNumber: newNum++, text };
  });
  const header = `@@ -1,${oldNum - 1} +1,${newNum - 1} @@`;
  const patch = `diff --git a/README.md b/README.md\n--- a/README.md\n+++ b/README.md\n${header}\n${diffBody.join("\n")}\n`;

  await page.route("**/api/files/old/README.md.json", async (route) => {
    await route.fulfill({ json: { path: "README.md", side: "old", content: oldMd } });
  });
  await page.route("**/api/files/new/README.md.json", async (route) => {
    await route.fulfill({ json: { path: "README.md", side: "new", content: newMd } });
  });
  await page.route(`**/api/hunks/${MIXED_GROUP_DOCS}.json`, async (route) => {
    const hunk = {
      path: "README.md",
      oldStart: 1,
      oldLines: oldNum - 1,
      newStart: 1,
      newLines: newNum - 1,
      header,
      language: "markdown",
      lines,
    };
    await route.fulfill({
      json: {
        hunks: [hunk],
        files: [
          {
            path: "README.md",
            kind: "text",
            status: "modified",
            patch,
            added: lines.filter((l) => l.kind === "add").length,
            removed: lines.filter((l) => l.kind === "del").length,
            complete: true,
            hunks: [hunk],
          },
        ],
      },
    });
  });

  await open(page, group(MIXED_GROUP_DOCS));
  await expect(page.getByText("Writes static site")).toBeVisible();

  // Comment on a single-line list item (line 7).
  const listCell = page.locator('[data-md-tone="add"][data-md-lines="7"]');
  await listCell.hover();
  await listCell.getByRole("button", { name: "Comment on line 7" }).click();
  const composer = page.locator("[data-composer]");
  await expect(composer).toBeVisible();
  await expect(composer).toContainText("Line 7");
  await page.keyboard.type("Make word match list item.");
  await expect(page.getByRole("button", { name: "Rendered", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("button", { name: "Add comment" }).click();
  await expect(listCell.getByText("Make word match list item.")).toBeVisible();
  await expect(listCell.getByText("line 7")).toBeVisible();

  // Comment on a multi-line wrapped paragraph (lines 3–4, block-range compromise).
  const paraCell = page.locator('[data-md-tone="add"][data-md-lines="3-4"]');
  await paraCell.hover();
  await paraCell.getByRole("button", { name: "Comment on lines 3–4" }).click();
  await expect(composer).toContainText("Lines 3–4");
  await page.keyboard.type("Shorten this intro paragraph.");
  await page.getByRole("button", { name: "Add comment" }).click();
  await expect(paraCell.getByText("Shorten this intro paragraph.")).toBeVisible();

  const oldParaCell = page.locator('[data-md-tone="del"][data-md-lines="3-4"]');
  await oldParaCell.hover();
  await oldParaCell.getByRole("button", { name: "Comment on base lines 3–4" }).click();
  await expect(composer).toContainText("Base lines 3–4");
  await page.keyboard.type("Keep one detail from the old intro.");
  await page.getByRole("button", { name: "Add comment" }).click();
  await expect(oldParaCell.getByText("Keep one detail from the old intro.")).toBeVisible();

  const tableRow12 = page.locator('[data-md-tone="add"] tr[data-md-row-lines="12"]');
  await tableRow12.hover();
  await tableRow12.getByRole("button", { name: "Comment on line 12" }).click();
  await expect(composer).toContainText("Line 12");
  await page.keyboard.type("Mention the output flag for export.");
  await page.getByRole("button", { name: "Add comment" }).click();
  const row12Comment = page.locator(
    '[data-md-tone="add"] tr[data-md-row-lines="12"] + tr[data-md-comment-row]',
  );
  await expect(row12Comment.getByText("Mention the output flag for export.")).toBeVisible();

  await waitForCode(page);
  const codeDiffLine16 = page
    .locator("diffs-container")
    .first()
    .locator('[data-line-type="change-addition"][data-line="16"]');
  await codeDiffLine16.hover();
  await frames(page, 2);
  await page
    .locator("diffs-container")
    .first()
    .locator("[data-utility-button]:visible")
    .first()
    .click();
  await expect(composer).toBeVisible();
  await page.keyboard.type("Use a constant for mode.");
  await page.getByRole("button", { name: "Add comment" }).click();
  await expect(page.getByText("Use a constant for mode.")).toBeVisible();

  const addedCodeLine21 = page.locator("diffs-container").nth(1).locator('[data-line="21"]');
  await addedCodeLine21.hover();
  await frames(page, 2);
  await page
    .locator("diffs-container")
    .nth(1)
    .locator("[data-utility-button]:visible")
    .first()
    .click();
  await expect(composer).toBeVisible();
  await page.keyboard.type("Run check:changed here too.");
  await page.getByRole("button", { name: "Add comment" }).click();
  await expect(page.getByText("Run check:changed here too.")).toBeVisible();

  // Shift+click range across list items (lines 6–7) preserves already-typed text, then cancels with Escape.
  const item6 = page.locator('[data-md-tone="context"][data-md-lines="6"]');
  await item6.hover();
  await item6.getByRole("button", { name: "Comment on line 6" }).click();
  await expect(composer).toContainText("Line 6");
  await page.keyboard.type("Keep both list items aligned.");
  await listCell.hover();
  await listCell.getByRole("button", { name: "Comment on line 7" }).click({ modifiers: ["Shift"] });
  await expect(composer).toContainText("Lines 6–7");
  await expect(composer.locator("textarea")).toHaveValue("Keep both list items aligned.");
  await expect(item6).toHaveAttribute("data-md-selected", "");
  await expect(listCell).toHaveAttribute("data-md-selected", "");
  await page.keyboard.press("Escape");
  await expect(composer).toHaveCount(0);

  // Verify Your comments sheet lists exact consistent source locations for all 6 comments.
  await page.getByRole("button", { name: "Your comments: 6" }).click();
  const sheet = page.getByRole("dialog", { name: "Your comments" });
  for (const label of [
    "README.md:7",
    "README.md:3-4",
    "README.md:3-4 (base)",
    "README.md:12",
    "README.md:16",
    "README.md:21",
  ]) {
    await expect(sheet.locator("code", { hasText: label }).first()).toBeVisible();
  }
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();

  // Switch to Source view: all rendered comments appear in Source, and a Source comment on the
  //    table delimiter row (line 10) attaches cleanly to the header row (line 9) back in Rendered view.
  await page.getByRole("button", { name: "Source", exact: true }).click();
  await waitForCode(page);
  for (const body of [
    "Make word match list item.",
    "Shorten this intro paragraph.",
    "Keep one detail from the old intro.",
    "Mention the output flag for export.",
    "Use a constant for mode.",
    "Run check:changed here too.",
  ]) {
    await expect(page.getByText(body)).toBeVisible();
  }

  const sourceLine10 = page.locator('diffs-container [data-line="10"]').first();
  await sourceLine10.hover();
  await frames(page, 2);
  await page.locator("diffs-container [data-utility-button]:visible").first().click();
  await page.keyboard.type("Right-align the second column.");
  await page.getByRole("button", { name: "Add comment" }).click();

  await page.getByRole("button", { name: "Rendered", exact: true }).click();
  const headerCommentRow = page.locator(
    '[data-md-tone="add"] tr[data-md-row-lines="9"] + tr[data-md-comment-row]',
  );
  await expect(headerCommentRow.getByText("Right-align the second column.")).toBeVisible();
  await expect(headerCommentRow.getByText("line 10")).toBeVisible();

  // Split view: commenting on the left (base) context heading creates a base-side comment,
  //    and table comment cards fit inside the split pane without clipping their action buttons.
  await page.getByRole("button", { name: "Split", exact: true }).click();
  const splitTableOverflow = await page
    .locator('[data-md-tone="add"] tr[data-md-comment-row]')
    .first()
    .evaluate((row) => {
      const wrap = row.closest("div");
      return wrap ? wrap.scrollWidth - wrap.clientWidth : 0;
    });
  expect(splitTableOverflow).toBeLessThanOrEqual(1);
  const baseHeading = page.locator(
    '[data-md-tone="context"][data-md-side="old"][data-md-lines="1"]',
  );
  await baseHeading.hover();
  await baseHeading.getByRole("button", { name: "Comment on base line 1" }).click();
  await expect(composer).toContainText("Base line 1");
  await page.keyboard.type("Base heading note.");
  await page.getByRole("button", { name: "Add comment" }).click();
  await expect(baseHeading.getByText("Base heading note.")).toBeVisible();

  await baseHeading.getByRole("button", { name: "Edit comment" }).click();
  await baseHeading.locator("[data-composer] textarea").fill("Base heading note. Updated.");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(baseHeading.getByText("Base heading note. Updated.")).toBeVisible();
  await baseHeading.getByRole("button", { name: "Delete comment" }).click();
  await expect(baseHeading.getByText("Base heading note. Updated.")).toHaveCount(0);

  // Keyboard-only users can focus a rendered comment button and open the composer with Enter.
  const headHeadingBtn = page
    .locator('[data-md-tone="context"][data-md-side="new"][data-md-lines="1"]')
    .getByRole("button", { name: "Comment on line 1" });
  await headHeadingBtn.focus();
  await page.keyboard.press("Enter");
  await expect(composer).toBeVisible();
  await expect(composer).toContainText("Line 1");
  await page.keyboard.press("Escape");
  await expect(composer).toHaveCount(0);
});

test("rendered Markdown comments on docs/guide.md match Source view locations", async ({
  page,
}) => {
  await open(page, group(MIXED_GROUP_GUIDE));
  const betaCell = page.locator('[data-md-tone="add"][data-md-lines="8"]');
  await betaCell.hover();
  await betaCell.getByRole("button", { name: "Comment on line 8" }).click();
  await page.keyboard.type("Link issue #1 from this sentence.");
  await page.getByRole("button", { name: "Add comment" }).click();
  await expect(betaCell.getByText("Link issue #1 from this sentence.")).toBeVisible();

  await page.getByRole("button", { name: "Source", exact: true }).click();
  await waitForCode(page);
  await expect(page.getByText("Link issue #1 from this sentence.")).toBeVisible();

  await page.getByRole("button", { name: "Your comments: 1" }).click();
  const sheet = page.getByRole("dialog", { name: "Your comments" });
  await expect(sheet.locator("code", { hasText: "docs/guide.md:8" })).toBeVisible();
});

test("rendered comment on a wrapped paragraph longer than its hunk still appears in Source view", async ({
  page,
}) => {
  const baseLines = Array.from({ length: 10 }, (_, i) => `Wrapped sentence line ${i + 1}`);
  const headLines = baseLines.map((line, i) => (i === 1 ? "Wrapped sentence line 2 edited" : line));
  const hunkBody = [
    " Wrapped sentence line 1",
    "-Wrapped sentence line 2",
    "+Wrapped sentence line 2 edited",
    " Wrapped sentence line 3",
    " Wrapped sentence line 4",
    " Wrapped sentence line 5",
  ];
  const diffLines = [
    { kind: "ctx" as const, oldNumber: 1, newNumber: 1, text: "Wrapped sentence line 1" },
    { kind: "del" as const, oldNumber: 2, newNumber: null, text: "Wrapped sentence line 2" },
    { kind: "add" as const, oldNumber: null, newNumber: 2, text: "Wrapped sentence line 2 edited" },
    { kind: "ctx" as const, oldNumber: 3, newNumber: 3, text: "Wrapped sentence line 3" },
    { kind: "ctx" as const, oldNumber: 4, newNumber: 4, text: "Wrapped sentence line 4" },
    { kind: "ctx" as const, oldNumber: 5, newNumber: 5, text: "Wrapped sentence line 5" },
  ];
  const header = "@@ -1,5 +1,5 @@";
  const patch = `diff --git a/README.md b/README.md\n--- a/README.md\n+++ b/README.md\n${header}\n${hunkBody.join("\n")}\n`;

  await page.route("**/api/files/old/README.md.json", async (route) => {
    await route.fulfill({
      json: { path: "README.md", side: "old", content: baseLines.join("\n") },
    });
  });
  await page.route("**/api/files/new/README.md.json", async (route) => {
    await route.fulfill({
      json: { path: "README.md", side: "new", content: headLines.join("\n") },
    });
  });
  await page.route(`**/api/hunks/${MIXED_GROUP_DOCS}.json`, async (route) => {
    const hunk = {
      path: "README.md",
      oldStart: 1,
      oldLines: 5,
      newStart: 1,
      newLines: 5,
      header,
      language: "markdown",
      lines: diffLines,
    };
    await route.fulfill({
      json: {
        hunks: [hunk],
        files: [
          {
            path: "README.md",
            kind: "text",
            status: "modified",
            patch,
            added: 1,
            removed: 1,
            // Incomplete file (no hydration/expand in Source view): comment must still anchor inside the hunk.
            complete: false,
            hunks: [hunk],
          },
        ],
      },
    });
  });

  await open(page, group(MIXED_GROUP_DOCS));
  const para = page.locator('[data-md-tone="add"][data-md-lines="1-10"]');
  await para.hover();
  await para.getByRole("button", { name: "Comment on lines 1–10" }).click();
  await page.keyboard.type("Tighten this 10-line paragraph.");
  await page.getByRole("button", { name: "Add comment" }).click();
  await expect(para.getByText("Tighten this 10-line paragraph.")).toBeVisible();

  await page.getByRole("button", { name: "Source", exact: true }).click();
  await expect(page.locator("diffs-container")).toBeVisible();
  await expect(page.getByText("Tighten this 10-line paragraph.")).toBeVisible();
  await expect(page.getByText("lines 1–10")).toBeVisible();
});

test("focus slices on a rendered Markdown file share one draft and allow Shift+click across cuts", async ({
  page,
}) => {
  const baseLines = [
    "# Top heading",
    "",
    "Middle alpha.",
    "",
    "Middle beta.",
    "",
    "Middle gamma.",
    "",
    "Old bottom line.",
  ];
  const headLines = [
    "# Top heading edited",
    "",
    "Middle alpha.",
    "",
    "Middle beta.",
    "",
    "Middle gamma.",
    "",
    "New bottom line.",
  ];
  const hunkBody = [
    "-# Top heading",
    "+# Top heading edited",
    " ",
    " Middle alpha.",
    " ",
    " Middle beta.",
    " ",
    " Middle gamma.",
    " ",
    "-Old bottom line.",
    "+New bottom line.",
  ];
  let oldNum = 1;
  let newNum = 1;
  const diffLines = hunkBody.map((raw) => {
    const text = raw.slice(1);
    if (raw.startsWith("+"))
      return { kind: "add" as const, oldNumber: null, newNumber: newNum++, text };
    if (raw.startsWith("-"))
      return { kind: "del" as const, oldNumber: oldNum++, newNumber: null, text };
    return { kind: "ctx" as const, oldNumber: oldNum++, newNumber: newNum++, text };
  });
  const header = `@@ -1,${oldNum - 1} +1,${newNum - 1} @@`;
  const patch = `diff --git a/README.md b/README.md\n--- a/README.md\n+++ b/README.md\n${header}\n${hunkBody.join("\n")}\n`;

  await page.route("**/api/review.json", async (route) => {
    const response = await route.fetch();
    const json = (await response.json()) as {
      groups: {
        id: string;
        focus?: {
          path: string;
          side: "old" | "new";
          start: number;
          end: number;
          caption: string;
        }[];
      }[];
    };
    const docsGroup = json.groups.find((g) => g.id === MIXED_GROUP_DOCS);
    if (docsGroup !== undefined) {
      docsGroup.focus = [
        { path: "README.md", side: "new", start: 1, end: 1, caption: "Top heading." },
        { path: "README.md", side: "new", start: 9, end: 9, caption: "Bottom line." },
      ];
    }
    await route.fulfill({ response, json });
  });
  await page.route("**/api/files/old/README.md.json", (route) =>
    route.fulfill({ json: { path: "README.md", side: "old", content: baseLines.join("\n") } }),
  );
  await page.route("**/api/files/new/README.md.json", (route) =>
    route.fulfill({ json: { path: "README.md", side: "new", content: headLines.join("\n") } }),
  );
  await page.route(`**/api/hunks/${MIXED_GROUP_DOCS}.json`, (route) => {
    const hunk = {
      path: "README.md",
      oldStart: 1,
      oldLines: oldNum - 1,
      newStart: 1,
      newLines: newNum - 1,
      header,
      language: "markdown",
      lines: diffLines,
    };
    return route.fulfill({
      json: {
        hunks: [hunk],
        files: [
          {
            path: "README.md",
            kind: "text",
            status: "modified",
            patch,
            added: 2,
            removed: 2,
            complete: true,
            hunks: [hunk],
          },
        ],
      },
    });
  });

  await open(page, group(MIXED_GROUP_DOCS));
  const topCell = page.locator('[data-md-tone="add"][data-md-lines="1"]');
  const bottomCell = page.locator('[data-md-tone="add"][data-md-lines="9"]');
  await expect(topCell).toBeVisible();
  await expect(bottomCell).toBeVisible();

  await topCell.hover();
  await topCell.getByRole("button", { name: "Comment on line 1" }).click();
  await page.keyboard.type("Spans both focus slices.");
  await expect(page.locator("[data-composer]")).toHaveCount(1);

  // Shift+click into the second focus slice extends the same draft and preserves typed text.
  await bottomCell.hover();
  await bottomCell
    .getByRole("button", { name: "Comment on line 9" })
    .click({ modifiers: ["Shift"] });
  await expect(page.locator("[data-composer]")).toHaveCount(1);
  await expect(page.locator("[data-composer]")).toContainText("Lines 1–9");
  await expect(page.locator("[data-composer] textarea")).toHaveValue("Spans both focus slices.");

  // Plain click back in the first focus slice replaces the draft with a fresh composer.
  await topCell.hover();
  await topCell.getByRole("button", { name: "Comment on line 1" }).click();
  await expect(page.locator("[data-composer]")).toHaveCount(1);
  await expect(page.locator("[data-composer]")).toContainText("Line 1");
  await expect(page.locator("[data-composer] textarea")).toHaveValue("");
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

test("the slider shows the image that loads when the other side is missing", async ({ page }) => {
  // A clone often lacks the Git LFS object of the base image.
  await page.route("**/api/images/old/images/wider.png", (route) =>
    route.fulfill({ contentType: "image/png", body: "" }),
  );
  await open(page, group(MIXED_GROUP_IMAGES));
  await page.getByRole("button", { name: "Slider" }).first().click();
  const card = imageCard(page, "images/wider.png");
  await card.scrollIntoViewIfNeeded();
  await expect(card.getByAltText("Head")).toBeVisible();
  await expect(card.getByText("Image missing")).toBeVisible();
  await expect(imageCard(page, "images/smaller.png").getByRole("slider")).toBeAttached();
});

test("questions opened in one group stay closed in the next one on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/review.json", async (route) => {
    const response = await route.fetch();
    const body = (await response.json()) as ApiReview;
    for (const item of body.groups) item.questions = [`Why ${item.id}?`];
    await route.fulfill({ response, json: body });
  });
  await open(page, group(MIXED_GROUP_APP));
  await page.getByRole("button", { name: "Questions" }).click();
  await expect(page.getByText(`Why ${MIXED_GROUP_APP}?`)).toBeVisible();
  await page.evaluate((hash) => (location.hash = hash), group(MIXED_GROUP_IMAGES));
  await expect(page.getByRole("button", { name: "Questions" })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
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

test("marking a file viewed in one group keeps its other hunks unviewed and expanded in another group", async ({
  page,
}) => {
  const dir = await mkdtemp(join(tmpdir(), "comprehende-split-viewed-"));
  let server: Awaited<ReturnType<typeof startServer>> | undefined;
  try {
    const built = await buildExampleFixture(dir);
    const review = JSON.parse(await readFile(built.dataPath, "utf8")) as {
      groups: {
        id: string;
        hunkRefs: string[];
        notes?: { line: number }[];
      }[];
    };
    const appGroup = review.groups.find((g) => g.id === MIXED_GROUP_APP)!;
    const testGroup = review.groups.find((g) => g.id === MIXED_GROUP_APP_TEST)!;
    appGroup.hunkRefs = ["src/app.ts@1+1"];
    testGroup.hunkRefs.push("src/app.ts@97+97");
    appGroup.notes = (appGroup.notes ?? []).filter((n) => n.line < 50);
    await writeFile(built.dataPath, JSON.stringify(review, null, 2));

    server = await startServer({ cwd: built.repo.root, dataPath: built.dataPath, port: 0 });
    const baseUrl = server.url;
    const goto = async (hash: string) => {
      await page.goto(`${baseUrl}/${hash}`);
      await page.locator('main[aria-busy="false"]').waitFor();
      await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    };
    await goto(group(MIXED_GROUP_APP_TEST));
    const appCardInTest = page.locator("article").filter({ hasText: "app.ts" }).last();
    await expect(appCardInTest).toContainText("1 hunk");
    await expect(
      appCardInTest.getByRole("checkbox", { name: "Viewed", exact: true }),
    ).toHaveAttribute("aria-checked", "false");
    await expect(appCardInTest.getByRole("button", { name: "Collapse file" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );

    await goto(group(MIXED_GROUP_APP));
    const appCardInApp = page.locator("article").filter({ hasText: "app.ts" }).first();
    await expect(appCardInApp).toContainText("1 hunk");
    await appCardInApp.getByRole("checkbox", { name: "Viewed", exact: true }).click();
    await expect(
      page.getByRole("checkbox", { name: "Mark App export as not viewed" }),
    ).toHaveAttribute("aria-checked", "true");
    await expect(appCardInApp.getByRole("button", { name: "Expand file" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    // Overall file progress stays hidden until every hunk of src/app.ts is viewed.
    await expect(page.locator('header [role="status"]')).toHaveCount(0);

    // Returning to `app-test`: src/app.ts is still unviewed and expanded, and group toggle is unchecked.
    await goto(group(MIXED_GROUP_APP_TEST));
    await expect(
      page.getByRole("checkbox", { name: "Mark App name test as viewed" }),
    ).toHaveAttribute("aria-checked", "false");
    await expect(
      appCardInTest.getByRole("checkbox", { name: "Viewed", exact: true }),
    ).toHaveAttribute("aria-checked", "false");
    await expect(appCardInTest.getByRole("button", { name: "Collapse file" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );

    // Reloading preserves per-hunk viewed state across groups.
    await page.reload();
    await page.locator('main[aria-busy="false"]').waitFor();
    await expect(
      appCardInTest.getByRole("checkbox", { name: "Viewed", exact: true }),
    ).toHaveAttribute("aria-checked", "false");
    await expect(appCardInTest.getByRole("button", { name: "Collapse file" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await expect(page.getByRole("link", { name: /^App export,/ })).toHaveAttribute(
      "aria-label",
      /All files viewed/,
    );

    // Mark group viewed in `app-test`: completes both app.test.ts and src/app.ts overall.
    await page.getByRole("checkbox", { name: "Mark App name test as viewed" }).click();
    await expect(
      page.getByRole("checkbox", { name: "Mark App name test as not viewed" }),
    ).toHaveAttribute("aria-checked", "true");
    await expect(
      appCardInTest.getByRole("checkbox", { name: "Viewed", exact: true }),
    ).toHaveAttribute("aria-checked", "true");
    await expect(page.locator('header [role="status"]')).toHaveAttribute(
      "aria-label",
      /2 of \d+ files viewed/,
    );

    // Unmarking `app-test` keeps `app` viewed and drops overall progress back to 0.
    await page.getByRole("checkbox", { name: "Mark App name test as not viewed" }).click();
    await expect(
      appCardInTest.getByRole("checkbox", { name: "Viewed", exact: true }),
    ).toHaveAttribute("aria-checked", "false");
    await expect(page.getByRole("link", { name: /^App export,/ })).toHaveAttribute(
      "aria-label",
      /All files viewed/,
    );
    await expect(page.locator('header [role="status"]')).toHaveCount(0);

    // The `v` shortcut toggles only the current group's hunk of src/app.ts.
    await goto(group(MIXED_GROUP_APP));
    await expect(
      appCardInApp.getByRole("checkbox", { name: "Viewed", exact: true }),
    ).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("v");
    await expect(
      appCardInApp.getByRole("checkbox", { name: "Viewed", exact: true }),
    ).toHaveAttribute("aria-checked", "false");
    await expect(appCardInApp.getByRole("button", { name: "Collapse file" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await page.keyboard.press("v");
    await expect(
      appCardInApp.getByRole("checkbox", { name: "Viewed", exact: true }),
    ).toHaveAttribute("aria-checked", "true");
    await goto(group(MIXED_GROUP_APP_TEST));
    await expect(
      appCardInTest.getByRole("checkbox", { name: "Viewed", exact: true }),
    ).toHaveAttribute("aria-checked", "false");
  } finally {
    if (server !== undefined) {
      const running = server;
      await new Promise<void>((resolve, reject) => {
        running.server.close((error) => (error ? reject(error) : resolve()));
        running.server.closeAllConnections();
      });
    }
    await rm(dir, { recursive: true, force: true });
  }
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
    await page.getByRole("button", { name: "Display" }).click();
    await expect(page.getByRole("menuitem", { name: /Refresh/i })).toHaveCount(0);
    await page.keyboard.press("Escape");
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

  test("rendered Markdown comment button works on a touch screen without overflow", async ({
    page,
  }) => {
    await open(page, group(MIXED_GROUP_GUIDE));
    const btn = page.getByRole("button", { name: "Comment on line 8" });
    await expect(btn).toBeVisible();
    await btn.tap();
    const area = page.locator("[data-composer] textarea");
    await expect(area).toBeVisible();
    const fontSize = await area.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(fontSize).toBeGreaterThanOrEqual(16);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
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

test("blame of an empty file shows no stamps and no error", async ({ page }) => {
  await page.route("**/api/blame/new/src/app.ts.json", (route) =>
    route.fulfill({ json: { runs: [], content: "" } satisfies ApiBlame }),
  );
  await open(page, group(MIXED_GROUP_APP));
  await page
    .getByRole("button", { name: /open file/i })
    .first()
    .click();
  const inspector = page.locator(".review-inspector");
  await waitForCode(page, ".review-inspector diffs-container");
  await inspector.getByRole("button", { name: "Blame", exact: true }).click();
  await expect(inspector).toHaveAttribute("aria-busy", "false");
  await expect(inspector.locator("diffs-container")).toHaveCount(1);
  await expect(inspector.getByText(/^Lines? \d/)).toHaveCount(0);
  // Pierre draws one blank line for empty text.
  await expect(inspector.locator("[data-line]")).toHaveText([/^\s*$/]);
});

baseTest("inspector blame degrades cleanly when a static export omits blame", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => {
    pageErrors.push(error.message);
  });
  await page.route("**/api/blame/**", (route) =>
    route.fulfill({
      status: 404,
      contentType: "text/html",
      body: "<!doctype html><html><body><h1>404 Not Found</h1></body></html>",
    }),
  );

  await open(page, group(MIXED_GROUP_APP));
  await waitForCode(page);
  await page
    .getByRole("button", { name: /open file/i })
    .first()
    .click();
  await page.getByRole("button", { name: "Blame", exact: true }).click();
  await expect(page.getByText("Blame is not included for this file in this export.")).toBeVisible();
  await expect(page.getByText("404 Not Found")).toHaveCount(0);

  await page.getByRole("button", { name: "File", exact: true }).click();
  await waitForCode(page, ".review-inspector diffs-container");

  // Also verify JSON `{ error: "not found" }` (what `startStaticSite` returns).
  await page.unroute("**/api/blame/**");
  await page.route("**/api/blame/**", (route) =>
    route.fulfill({
      status: 404,
      contentType: "application/json",
      body: JSON.stringify({ error: "not found" }),
    }),
  );
  await page.getByRole("button", { name: "Blame", exact: true }).click();
  await expect(page.getByText("Blame is not included for this file in this export.")).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test("normal reload picks up a republished static export under max-age=600 while revalidating unchanged files", async ({
  page,
}) => {
  const dir = await mkdtemp(join(tmpdir(), "comprehende-cache-bust-"));
  const repoDir = join(dir, "repo");
  const dataPath = join(dir, "review.json");
  const solid = (rgb: Rgb) => encodePng(32, 32, () => [rgb[0], rgb[1], rgb[2], 255]);
  const BLUE: Rgb = [30, 90, 220];
  const RED: Rgb = [220, 40, 40];
  const GREEN: Rgb = [40, 190, 80];

  const mimeTypes: Record<string, string> = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".woff2": "font/woff2",
  };

  let activeSite = join(dir, "site1");
  const apiHits = new Map<string, number[]>();
  const server = createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url ?? "/", "http://127.0.0.1").pathname);
    const rel = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
    const file = join(activeSite, rel);
    if (!existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404).end();
      return;
    }
    const body = readFileSync(file);
    const etag = `"${createHash("sha256").update(body).digest("hex").slice(0, 16)}"`;
    const notModified = req.headers["if-none-match"] === etag;
    const status = notModified ? 304 : 200;
    if (pathname.startsWith("/api/")) {
      const list = apiHits.get(pathname) ?? [];
      list.push(status);
      apiHits.set(pathname, list);
    }
    if (notModified) {
      res.writeHead(304, { etag, "cache-control": "max-age=600" }).end();
      return;
    }
    res
      .writeHead(200, {
        "content-type": mimeTypes[extname(file)] ?? "application/octet-stream",
        "cache-control": "max-age=600",
        etag,
        "content-length": body.length,
      })
      .end(body);
  });

  const allText = () =>
    page.evaluate(() => {
      const out: string[] = [];
      const walk = (root: Document | ShadowRoot) => {
        for (const node of root.querySelectorAll("*")) {
          if (node.shadowRoot) {
            out.push(node.shadowRoot.textContent ?? "");
            walk(node.shadowRoot);
          }
        }
      };
      walk(document);
      return `${document.body.innerText}\n${out.join("\n")}`;
    });

  const expectImgColor = async (img: Locator, want: Rgb) => {
    await expect(img).toBeVisible();
    await img.scrollIntoViewIfNeeded();
    await expect
      .poll(async () => {
        await img.evaluate((el: HTMLImageElement) => el.decode());
        const shot = decodePng(await img.screenshot({ animations: "disabled" }));
        const x = Math.floor(shot.width / 2);
        const y = Math.floor(shot.height / 2);
        const i = (y * shot.width + x) * 4;
        const got: Rgb = [shot.rgba[i] ?? 0, shot.rgba[i + 1] ?? 0, shot.rgba[i + 2] ?? 0];
        return near(got, want);
      })
      .toBe(true);
  };

  const card = (name: string) => page.locator("article").filter({ hasText: name });

  const waitReady = async () => {
    await page.locator('main[aria-busy="false"]').waitFor();
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    await waitForCode(page);
  };

  const expectApiStatuses = async (expected: Record<string, number[]>) => {
    for (const [pathname, statuses] of Object.entries(expected)) {
      await expect.poll(() => apiHits.get(pathname), pathname).toEqual(statuses);
    }
  };

  const triggerReload = async (paths: readonly string[]) => {
    await Promise.all([
      ...paths.map((pathname) =>
        page.waitForResponse((res) => new URL(res.url()).pathname === pathname),
      ),
      page.reload(),
    ]);
  };

  try {
    await initEmptyRepo(repoDir);
    await writeRepoFiles(repoDir, {
      "a.ts": 'export const value = "BASE";\n',
      "shot.png": solid(BLUE),
      "keep.png": solid(BLUE),
      "guide.md": "# Guide\n\n![Shot](shot.png)\n",
    });
    const base = await commitRepo(repoDir, "Base");

    await writeRepoFiles(repoDir, {
      "a.ts": 'export const value = "VERSION_ONE";\n',
      "shot.png": solid(RED),
      "keep.png": solid(GREEN),
      "guide.md": "# Guide\n\n![Shot](shot.png)\n\nVersion one docs.\n",
    });
    const one = await commitRepo(repoDir, "One");
    const index = await cmdIndex(repoDir, base, one);
    await writeCoveringDocument(dataPath, index);
    const site1 = join(dir, "site1");
    await exportStaticSite({ cwd: repoDir, dataPath, outDir: site1 });

    await writeRepoFiles(repoDir, {
      "a.ts": 'export const value = "VERSION_TWO";\n',
      "shot.png": solid(GREEN),
      "guide.md": "# Guide\n\n![Shot](shot.png)\n\nVersion two docs.\n",
    });
    const two = await commitRepo(repoDir, "Two");
    await cmdRefresh(repoDir, dataPath, base, two);
    const site2 = join(dir, "site2");
    await exportStaticSite({ cwd: repoDir, dataPath, outDir: site2 });

    activeSite = site1;
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("server failed to bind");
    const baseUrl = `http://127.0.0.1:${address.port}`;

    // Initial load on export 1, with no in-app Refresh button or `r` shortcut.
    await page.goto(`${baseUrl}/${group("all")}`);
    await waitReady();
    await expect(page.getByRole("button", { name: "Refresh" })).toHaveCount(0);
    expect(await allText()).toContain("VERSION_ONE");
    await expectImgColor(card("shot.png").locator('img[alt="Base"]'), BLUE);
    await expectImgColor(card("shot.png").locator('img[alt="Head"]'), RED);
    await expectImgColor(card("keep.png").locator('img[alt="Head"]'), GREEN);
    await expect(page.getByText("Version one docs.")).toBeVisible();
    await expectImgColor(page.getByRole("img", { name: "Shot", exact: true }), RED);

    // Pixel diff mode computes the diff cleanly against the loaded image URLs.
    await card("shot.png").getByRole("button", { name: "Pixel diff", exact: true }).click();
    await expect(card("shot.png").getByText("1,024 of 1,024 pixels differ")).toBeVisible();
    await card("shot.png").getByRole("button", { name: "Side by side", exact: true }).click();

    // Open File Inspector on both image and text so their responses enter browser cache before reload.
    await card("shot.png")
      .getByRole("button", { name: /open file/i })
      .click();
    await expectImgColor(page.locator('.review-inspector img[alt="Head shot.png"]'), RED);
    await page.keyboard.press("Escape");
    await card("a.ts")
      .getByRole("button", { name: /open file/i })
      .click();
    await waitForCode(page, ".review-inspector diffs-container");
    expect(await allText()).toContain("VERSION_ONE");
    await page.keyboard.press("Escape");

    apiHits.clear();
    await page.keyboard.press("r");
    await frames(page, 3);
    expect([...apiHits.keys()]).toEqual([]);

    activeSite = site2;
    await triggerReload(["/api/review.json", "/api/hunks/all.json"]);
    await waitReady();
    expect(await allText()).toContain("VERSION_TWO");
    expect(await allText()).not.toContain("VERSION_ONE");
    await expectImgColor(card("shot.png").locator('img[alt="Base"]'), BLUE);
    await expectImgColor(card("shot.png").locator('img[alt="Head"]'), GREEN);
    await expectImgColor(card("keep.png").locator('img[alt="Head"]'), GREEN);
    await expect(page.getByText("Version two docs.")).toBeVisible();
    await expectImgColor(page.getByRole("img", { name: "Shot", exact: true }), GREEN);
    // Changed files returned 200; unchanged files revalidated with 304 without full re-download.
    await expectApiStatuses({
      "/api/files/new/a.ts.json": [200],
      "/api/files/old/a.ts.json": [304],
      "/api/images/new/shot.png": [200],
      "/api/images/old/shot.png": [304],
      "/api/images/new/keep.png": [304],
    });

    // File Inspector also shows updated payloads after reload.
    await card("shot.png")
      .getByRole("button", { name: /open file/i })
      .click();
    await expectImgColor(page.locator('.review-inspector img[alt="Head shot.png"]'), GREEN);
    await page.keyboard.press("Escape");
    await card("a.ts")
      .getByRole("button", { name: /open file/i })
      .click();
    await waitForCode(page, ".review-inspector diffs-container");
    expect(await allText()).toContain("VERSION_TWO");
    await page.keyboard.press("Escape");

    // Reload when nothing changed: every API payload revalidates with 304.
    apiHits.clear();
    await triggerReload(["/api/review.json", "/api/hunks/all.json"]);
    await waitReady();
    await expectApiStatuses({
      "/api/review.json": [304],
      "/api/hunks/all.json": [304],
      "/api/files/new/a.ts.json": [304],
      "/api/images/new/shot.png": [304],
    });
  } finally {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    });
    await rm(dir, { recursive: true, force: true });
  }
});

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

test("symlinks, bare files, footnotes, and rewritten notes all show", async ({ page }) => {
  const dir = await mkdtemp(join(tmpdir(), "comprehende-bare-"));
  const root = join(dir, "repo");
  const dataPath = join(dir, "review.json");
  let server: Awaited<ReturnType<typeof startServer>> | undefined;
  try {
    await initEmptyRepo(root);
    await writeRepoFiles(root, {
      "GUIDE.txt": "first old line\nsecond old line\n",
      "notes.md": "Text.\n",
      "run.sh": "echo run\n",
    });
    const base = await commitRepo(root, "Base");
    await writeRepoFiles(root, {
      "marker.txt": "",
      "notes.md": "Text[^why].\n\n[^why]: The reason.\n",
      "target.txt": "notes.md",
    });
    const target = (await git(root, ["hash-object", "-w", "target.txt"])).trim();
    await git(root, ["add", "marker.txt", "notes.md"]);
    await git(root, ["update-index", "--chmod=+x", "run.sh"]);
    await git(root, ["update-index", "--cacheinfo", `120000,${target},GUIDE.txt`]);
    await git(root, ["commit", "-m", "Head"]);
    const head = (await git(root, ["rev-parse", "HEAD"])).trim();

    await writeCoveringDocument(dataPath, await cmdIndex(root, base, head));
    const review = JSON.parse(await readFile(dataPath, "utf8")) as {
      groups: { id: string }[];
    };
    const withNote = (note: string) => ({
      ...review,
      groups: review.groups.map((item) => ({ ...item, fileNotes: { "run.sh": note } })),
    });
    await writeFile(join(dir, "old.json"), JSON.stringify(withNote("Old file note.")));
    await writeFile(
      dataPath,
      JSON.stringify({ ...withNote("New file note."), previous: "old.json" }),
    );

    server = await startServer({ cwd: root, dataPath, port: 0 });
    const card = (name: string) => page.locator("article").filter({ hasText: name });
    await page.goto(`${server.url}/${group(review.groups[0]!.id)}`);
    await page.locator('main[aria-busy="false"]').waitFor();
    await expect(card("GUIDE.txt")).toHaveCount(1);
    await expect(card("GUIDE.txt").getByText("second old line")).toBeVisible();
    await expect(card("GUIDE.txt").getByText("notes.md")).toBeVisible();
    await expect(card("marker.txt")).toContainText("Added empty file");
    await expect(card("run.sh")).toContainText("Mode 100644 → 100755");
    await expect(card("notes.md").getByText("The reason.")).toBeVisible();

    await page.goto(`${server.url}/#changes`);
    await expect(page.getByText("New file note.")).toBeVisible();
    await expect(page.getByText("Old file note.")).toBeVisible();
    await expect(page.getByText("The review text is the same.")).toHaveCount(0);
  } finally {
    if (server !== undefined) {
      const running = server;
      await new Promise<void>((resolve, reject) => {
        running.server.close((error) => (error ? reject(error) : resolve()));
        running.server.closeAllConnections();
      });
    }
    await rm(dir, { recursive: true, force: true });
  }
});
