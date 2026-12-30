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
import type { Page } from "@playwright/test";
import { buildExampleFixture } from "../scripts/build-fixture.ts";
import { exportStaticSite } from "../src/api/snapshot.ts";
import type { ApiBlame, ApiReview } from "../src/api/types.ts";
import { cmdIndex, cmdRefresh } from "../src/cli/commands.ts";
import { git } from "../src/git/exec.ts";
import { startServer } from "../src/server/http.ts";
import { MIN_BRIEF_PX } from "../src/ui/lib/files-pane.ts";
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
import { encodePng } from "../src/test/png.ts";
import { expect } from "./expect.ts";
import {
  PHONE,
  THEME_BACKGROUND,
  baseTest,
  groupHash,
  groupHashPattern,
  test,
} from "./fixtures.ts";
import type { Rgb } from "./matchers/diff.matchers.ts";
import { ChangesPage } from "./pages/changes.page.ts";
import { GroupPage } from "./pages/group.page.ts";
import { OverviewPage } from "./pages/overview.page.ts";
import { ReviewAppPage } from "./pages/review-app.page.ts";

test("letter shortcuts work with Caps Lock on", async ({ page }) => {
  const group = await GroupPage.open(page, MIXED_GROUP_APP);
  // A letter with no Shift held is what Caps Lock sends.
  const toggled = (await group.header.isWrapPressed()) ? "false" : "true";
  await group.pressKey("W");
  await expect(group.header.wrapButton).toHaveAttribute("aria-pressed", toggled);
  await group.pressKey("O");
  await expect(page).toHaveURL(/#overview$/);
});

test("a held ] steps one group, not one per key repeat", async ({ page }) => {
  const group = await GroupPage.open(page, MIXED_GROUP_APP);
  await group.holdKey("]", 3);
  await expect(page).toHaveURL(groupHashPattern(MIXED_GROUP_APP_TEST));
  await group.waitFrames(2);
  expect(page.url()).toMatch(groupHashPattern(MIXED_GROUP_APP_TEST));
});

test("Enter held on a web citation opens one tab", async ({ page }) => {
  await ReviewAppPage.stubWindowOpen(page);
  const group = await GroupPage.open(page, MIXED_GROUP_APP);
  await group.brief.citation("#1").focus();
  await group.holdKey("Enter", 3);
  await group.waitFrames(2);
  expect(await group.openedUrls()).toBe("https://example.com/issues/1");
});

test("rendered Markdown shows HTML as elements and images as pictures", async ({ page }) => {
  const group = await GroupPage.open(page, MIXED_GROUP_GUIDE);
  const guide = group.markdownFiles.named("docs/guide.md");
  await expect(guide.detailsSummary("Why beta")).toBeVisible();
  // A block that renders as nothing shows its source as code. Anywhere else, a tag is a bug.
  await expect(group).toHaveNoLeakedHtmlTags();
  // One image this change adds pixels to, one it leaves alone.
  for (const alt of ["Taller shot", "Architecture"]) {
    await expect(guide.inlineImage(alt)).toBeLoadedOutsideCode();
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

  await mockMarkdownFileRoute(page, {
    groupId: MIXED_GROUP_DOCS,
    oldContent: oldMd,
    newContent: newMd,
    diffBody: [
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
    ],
  });

  const group = await GroupPage.open(page, MIXED_GROUP_DOCS);
  const readme = group.markdownFiles.named("README.md");
  await expect(page.getByText("Writes static site")).toBeVisible();

  // Comment on a single-line list item (line 7).
  const listItem7 = readme.block({ tone: "add", lines: "7" });
  await listItem7.startComment();
  await expect(group.composer).toBeOpenFor("Line 7");
  await group.composer.type("Make word match list item.");
  await expect(readme.renderedViewButton).toHaveAttribute("aria-pressed", "true");
  await group.composer.submit();
  await expect(listItem7.root.getByText("Make word match list item.")).toBeVisible();
  await expect(listItem7.root.getByText("line 7")).toBeVisible();

  // Comment on a multi-line wrapped paragraph (lines 3–4, block-range compromise).
  const para = readme.block({ tone: "add", lines: "3-4" });
  await para.startComment();
  await expect(group.composer).toBeOpenFor("Lines 3–4");
  await group.composer.type("Shorten this intro paragraph.");
  await group.composer.submit();
  await expect(para.root.getByText("Shorten this intro paragraph.")).toBeVisible();

  const oldPara = readme.block({ tone: "del", lines: "3-4" });
  await oldPara.startComment();
  await expect(group.composer).toBeOpenFor("Base lines 3–4");
  await group.composer.type("Keep one detail from the old intro.");
  await group.composer.submit();
  await expect(oldPara.root.getByText("Keep one detail from the old intro.")).toBeVisible();

  const tableRow12 = readme.tableRow({ tone: "add", line: 12 });
  await tableRow12.startComment();
  await expect(group.composer).toBeOpenFor("Line 12");
  await group.composer.type("Mention the output flag for export.");
  await group.composer.submit();
  await expect(
    tableRow12.commentRow.getByText("Mention the output flag for export."),
  ).toBeVisible();

  await group.waitForCode();
  await readme.codeBlocks.first.addCommentOnLine(16, "Use a constant for mode.", {
    lineType: "change-addition",
  });
  await expect(page.getByText("Use a constant for mode.")).toBeVisible();

  await readme.codeBlocks.at(1).addCommentOnLine(21, "Run check:changed here too.");
  await expect(page.getByText("Run check:changed here too.")).toBeVisible();

  // Shift+click range across list items (lines 6–7) preserves already-typed text, then cancels with Escape.
  const item6 = readme.block({ tone: "context", lines: "6" });
  await item6.startComment();
  await expect(group.composer).toBeOpenFor("Line 6");
  await group.composer.type("Keep both list items aligned.");
  await listItem7.extendCommentRange();
  await expect(group.composer).toBeOpenFor("Lines 6–7", { draft: "Keep both list items aligned." });
  await expect(item6.root).toHaveAttribute("data-md-selected", "");
  await expect(listItem7.root).toHaveAttribute("data-md-selected", "");
  await group.composer.cancel();
  await expect(group.composer.root).toHaveCount(0);

  // Verify Your comments sheet lists exact consistent source locations for all 6 comments.
  await group.comments.open(6);
  await expect(group.comments).toListTargets([
    "README.md:7",
    "README.md:3-4",
    "README.md:3-4 (base)",
    "README.md:12",
    "README.md:16",
    "README.md:21",
  ]);
  await group.comments.close();
  await expect(group.comments.dialog).toBeHidden();

  // Switch to Source view: all rendered comments appear in Source, and a Source comment on the
  // table delimiter row (line 10) attaches cleanly to the header row (line 9) back in Rendered view.
  await readme.switchView("Source");
  await group.waitForCode();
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

  await readme.codeBlocks.first.addCommentOnLine(10, "Right-align the second column.");

  await readme.switchView("Rendered");
  const headerCommentRow = readme.tableRow({ tone: "add", line: 9 }).commentRow;
  await expect(headerCommentRow.getByText("Right-align the second column.")).toBeVisible();
  await expect(headerCommentRow.getByText("line 10")).toBeVisible();

  // Split view: commenting on the left (base) context heading creates a base-side comment,
  // and table comment cards fit inside the split pane without clipping their action buttons.
  await group.header.setDiffLayout("Split");
  const splitTableOverflow = await readme.root
    .locator('[data-md-tone="add"] tr[data-md-comment-row]')
    .first()
    .evaluate((row) => {
      const wrap = row.closest("div");
      return wrap ? wrap.scrollWidth - wrap.clientWidth : 0;
    });
  expect(splitTableOverflow).toBeLessThanOrEqual(1);

  const baseHeading = readme.block({ tone: "context", side: "old", lines: "1" });
  await baseHeading.startComment();
  await expect(group.composer).toBeOpenFor("Base line 1");
  await group.composer.type("Base heading note.");
  await group.composer.submit();
  await expect(baseHeading.root.getByText("Base heading note.")).toBeVisible();

  await baseHeading.editComment("Base heading note. Updated.");
  await expect(baseHeading.root.getByText("Base heading note. Updated.")).toBeVisible();
  await baseHeading.deleteComment();
  await expect(baseHeading.root.getByText("Base heading note. Updated.")).toHaveCount(0);

  // Keyboard-only users can focus a rendered comment button and open the composer with Enter.
  const headHeading = readme.block({ tone: "context", side: "new", lines: "1" });
  await headHeading.commentButton.focus();
  await group.pressKey("Enter");
  await expect(group.composer).toBeOpenFor("Line 1");
  await group.composer.cancel();
  await expect(group.composer.root).toHaveCount(0);
});

test("rendered Markdown comments on docs/guide.md match Source view locations", async ({
  page,
}) => {
  const group = await GroupPage.open(page, MIXED_GROUP_GUIDE);
  const guide = group.markdownFiles.named("docs/guide.md");
  const betaCell = guide.block({ tone: "add", lines: "8" });
  await betaCell.addComment("Link issue #1 from this sentence.");
  await expect(betaCell.root.getByText("Link issue #1 from this sentence.")).toBeVisible();

  await guide.switchView("Source");
  await group.waitForCode();
  await expect(page.getByText("Link issue #1 from this sentence.")).toBeVisible();

  await group.comments.open(1);
  await expect(group.comments).toListTargets(["docs/guide.md:8"]);
});

test("rendered comment on a wrapped paragraph longer than its hunk still appears in Source view", async ({
  page,
}) => {
  const baseLines = Array.from({ length: 10 }, (_, i) => `Wrapped sentence line ${i + 1}`);
  const headLines = baseLines.map((line, i) => (i === 1 ? "Wrapped sentence line 2 edited" : line));
  await mockMarkdownFileRoute(page, {
    groupId: MIXED_GROUP_DOCS,
    oldContent: baseLines.join("\n"),
    newContent: headLines.join("\n"),
    // Incomplete file (no hydration/expand in Source view): comment must still anchor inside the hunk.
    complete: false,
    diffBody: [
      " Wrapped sentence line 1",
      "-Wrapped sentence line 2",
      "+Wrapped sentence line 2 edited",
      " Wrapped sentence line 3",
      " Wrapped sentence line 4",
      " Wrapped sentence line 5",
    ],
  });

  const group = await GroupPage.open(page, MIXED_GROUP_DOCS);
  const readme = group.markdownFiles.named("README.md");
  const para = readme.block({ tone: "add", lines: "1-10" });
  await para.addComment("Tighten this 10-line paragraph.");
  await expect(para.root.getByText("Tighten this 10-line paragraph.")).toBeVisible();

  await readme.switchView("Source");
  await expect(readme.codeBlocks.first.root).toBeVisible();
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
  await mockMarkdownFileRoute(page, {
    groupId: MIXED_GROUP_DOCS,
    oldContent: baseLines.join("\n"),
    newContent: headLines.join("\n"),
    diffBody: [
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
    ],
  });

  const group = await GroupPage.open(page, MIXED_GROUP_DOCS);
  const readme = group.markdownFiles.named("README.md");
  const top = readme.block({ tone: "add", lines: "1" });
  const bottom = readme.block({ tone: "add", lines: "9" });
  await expect(top.root).toBeVisible();
  await expect(bottom.root).toBeVisible();

  await top.startComment();
  await group.composer.type("Spans both focus slices.");
  await expect(group.composer.root).toHaveCount(1);

  // Shift+click into the second focus slice extends the same draft and preserves typed text.
  await bottom.extendCommentRange();
  await expect(group.composer).toBeOpenFor("Lines 1–9", { draft: "Spans both focus slices." });

  // Plain click back in the first focus slice replaces the draft with a fresh composer.
  await top.startComment();
  await expect(group.composer).toBeOpenFor("Line 1", { draft: "" });
});

test("image cards fit the larger image in each direction", async ({ page }) => {
  const group = await GroupPage.open(page, MIXED_GROUP_IMAGES);
  for (const [path, size] of Object.entries(EXAMPLE_IMAGES)) {
    const width = Math.max(size.base[0], size.head[0]);
    const height = Math.max(size.base[1], size.head[1]);
    await expect(group.imageFiles.named(path)).toMatchStageAspectRatio(width, height);
  }
});

test("the image slider never shows head pixels on the base side", async ({ page }) => {
  const group = await GroupPage.open(page, MIXED_GROUP_IMAGES);
  await group.imageFiles.first.switchCompareMode("Slider");
  const base = { is: IMAGE_BASE_RGB };
  const head = { is: IMAGE_HEAD_RGB };
  const notHead = { not: IMAGE_HEAD_RGB };

  // The base is half as tall as the head: its empty lower half must not show the head.
  await expect(group.imageFiles.named("images/taller.png")).toHavePixels([
    [0.25, 0.25, base],
    [0.25, 0.75, notHead],
    [0.75, 0.75, head],
  ]);

  const wider = group.imageFiles.named("images/wider.png");
  await expect(wider).toHavePixels([
    [0.25, 0.5, base],
    [0.75, 0.5, head],
  ]);
  // All base: the narrow base leaves the right half empty, and the head stays hidden.
  await wider.moveSliderToEnd();
  await expect(wider).toHavePixels([
    [0.25, 0.5, base],
    [0.75, 0.5, notHead],
  ]);

  await expect(group.imageFiles.named("images/smaller.png")).toHavePixels([
    [0.25, 0.5, base],
    [0.75, 0.5, head],
  ]);
});

test("the slider shows the image that loads when the other side is missing", async ({ page }) => {
  // A clone often lacks the Git LFS object of the base image.
  await page.route("**/api/images/old/images/wider.png", (route) =>
    route.fulfill({ contentType: "image/png", body: "" }),
  );
  const group = await GroupPage.open(page, MIXED_GROUP_IMAGES);
  await group.imageFiles.first.switchCompareMode("Slider");
  const wider = group.imageFiles.named("images/wider.png");
  await wider.root.scrollIntoViewIfNeeded();
  await expect(wider.headImage).toBeVisible();
  await expect(wider.root.getByText("Image missing")).toBeVisible();
  await expect(group.imageFiles.named("images/smaller.png").slider).toBeAttached();
});

test("questions opened in one group stay closed in the next one on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/review.json", async (route) => {
    const response = await route.fetch();
    const body = (await response.json()) as ApiReview;
    for (const item of body.groups) item.questions = [`Why ${item.id}?`];
    await route.fulfill({ response, json: body });
  });
  const group = await GroupPage.open(page, MIXED_GROUP_APP);
  await group.brief.toggleQuestions();
  await expect(page.getByText(`Why ${MIXED_GROUP_APP}?`)).toBeVisible();
  await group.switchGroupByHash(MIXED_GROUP_IMAGES);
  await expect(group.brief.questionsToggle).toHaveAttribute("aria-expanded", "false");
});

test("focus ranges open on an added and on a deleted file", async ({ page }) => {
  const group = await GroupPage.open(page, MIXED_GROUP_APP_TEST);
  await expect(page.getByText("The test fails when")).toBeVisible();
  await expect(page.getByText('if (name !== "beta")')).toBeVisible();
  await group.gotoGroup(MIXED_GROUP_LEGACY);
  await expect(page.getByText("Both exports go with the file.")).toBeVisible();
  await expect(page.getByText("export const legacy = 1;")).toBeVisible();
});

test("line numbers stay aligned where they gain a digit", async ({ page }) => {
  const group = await GroupPage.open(page, MIXED_GROUP_APP);
  await expect(group.codeDiffContainingLine("100")).toHaveAlignedGutterLines(["99", "100", "101"]);
});

test("comments prompt switches between full and comments-only and sticks across reloads", async ({
  context,
  page,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const group = await GroupPage.open(page, MIXED_GROUP_APP);
  const note = "Keep the fallback path covered.";
  await group.brief.addCommentOn("Why", note);

  await group.comments.open(1);
  await expect(group.comments).toShowPromptMode("full");
  await group.comments.togglePromptPreview();
  await expect(group.comments).toShowPromptMode("full", { commentBody: note });

  await group.comments.sendToAgent();
  await expect(group.comments).toHaveCopiedPrompt("full", note);

  await group.comments.setPromptMode("comments");
  await expect(group.comments).toShowPromptMode("comments", { commentBody: note });

  await group.comments.sendToAgent();
  await expect(group.comments).toHaveCopiedPrompt("comments", note);

  await group.reload();
  await group.comments.open(1);
  await group.comments.togglePromptPreview();
  await expect(group.comments).toShowPromptMode("comments", { commentBody: note });

  // Delete all uses a themed AlertDialog rather than window.confirm.
  await group.comments.deleteAll({ confirm: false });
  await expect(group.comments.confirmDeleteDialog).toBeHidden();
  await expect(group.comments.dialog.getByText(note, { exact: true })).toBeVisible();

  await group.comments.deleteAll({ confirm: true });
  await expect(group.comments.confirmDeleteDialog).toBeHidden();
  await expect(group.comments.dialog.getByText("No comments.")).toBeVisible();
});

test("comment composer controls stay within the composer box in a narrow brief", async ({
  page,
}) => {
  const group = await GroupPage.open(page, MIXED_GROUP_APP);
  await group.brief.startCommentOn("Contract");
  await expect(group.composer).toKeepControlsWithinBounds();
});

test("overview previews attention inline and jumps straight to the group attention", async ({
  page,
}) => {
  const overview = await OverviewPage.open(page);
  const appRow = overview.groups.named("App export");
  await expect(appRow).not.toShowExpandedAttention(
    "A contract to check",
    "A caller that compares against",
  );

  await appRow.toggleAttention("A contract to check");
  await expect(appRow).toShowExpandedAttention(
    "A contract to check",
    "A caller that compares against",
  );

  const group = await appRow.openAttentionInGroup();
  await expect(group).toFocusAttention(MIXED_GROUP_APP);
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

  const overview = await OverviewPage.open(page);
  await overview.groups.named("App export").clickCitationCenter("#1");
  await expect(page).toHaveURL(/#overview$/);
});

test("mark group viewed works from Overview mechanical rows and Group headers", async ({
  page,
}) => {
  const overview = await OverviewPage.open(page);
  const relocationsToggle = overview.groups.named("File move and copy").viewedToggle;
  await expect(relocationsToggle.markViewedCheckbox).toHaveAttribute("aria-checked", "false");
  await relocationsToggle.markViewed();
  await expect(relocationsToggle.markNotViewedCheckbox).toHaveAttribute("aria-checked", "true");

  await relocationsToggle.markNotViewed();
  await expect(relocationsToggle.markViewedCheckbox).toHaveAttribute("aria-checked", "false");

  // Group header toggle marks every file in a multi-file group and toggles back cleanly.
  const moveGroup = await GroupPage.open(page, MIXED_GROUP_MOVE);
  const groupToggle = moveGroup.brief.viewedToggle("Moved block");
  await expect(groupToggle.markViewedCheckbox).toHaveAttribute("aria-checked", "false");
  await groupToggle.markViewed();
  await expect(groupToggle.markNotViewedCheckbox).toHaveAttribute("aria-checked", "true");
  await expect(moveGroup.files.articles).toHaveCount(2);
  await expect(moveGroup.files.at(0)).toBeViewedAndCollapsed();
  await expect(moveGroup.files.at(1)).toBeViewedAndCollapsed();

  await groupToggle.markNotViewed();
  await expect(moveGroup.files.at(0)).toBeUnviewedAndExpanded();
  await expect(moveGroup.files.at(1)).toBeUnviewedAndExpanded();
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
    const group = await GroupPage.open(page, MIXED_GROUP_APP_TEST, { baseUrl: server.url });
    const appCard = group.files.named("src/app.ts");
    await expect(appCard.root).toContainText("1 hunk");
    await expect(appCard).toBeUnviewedAndExpanded();

    await group.gotoGroup(MIXED_GROUP_APP);
    await expect(appCard.root).toContainText("1 hunk");
    await appCard.toggleViewed();
    await expect(group.brief.viewedToggle("App export").markNotViewedCheckbox).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await expect(appCard).toBeViewedAndCollapsed();
    // Overall file progress stays hidden until every hunk of src/app.ts is viewed.
    await expect(group.header.viewedProgress).toHaveCount(0);

    // Returning to `app-test`: src/app.ts is still unviewed and expanded, and group toggle is unchecked.
    await group.gotoGroup(MIXED_GROUP_APP_TEST);
    await expect(group.brief.viewedToggle("App name test").markViewedCheckbox).toHaveAttribute(
      "aria-checked",
      "false",
    );
    await expect(appCard).toBeUnviewedAndExpanded();

    // Reloading preserves per-hunk viewed state across groups.
    await group.reload();
    await expect(appCard).toBeUnviewedAndExpanded();
    await expect(group.sidebar.groupNamed("App export")).toHaveAttribute(
      "aria-label",
      /All files viewed/,
    );

    // Mark group viewed in `app-test`: completes both app.test.ts and src/app.ts overall.
    await group.brief.viewedToggle("App name test").markViewed();
    await expect(group.brief.viewedToggle("App name test").markNotViewedCheckbox).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await expect(appCard).toBeViewedAndCollapsed();
    await expect(group.header.viewedProgress).toHaveAttribute(
      "aria-label",
      /2 of \d+ files viewed/,
    );

    // Unmarking `app-test` keeps `app` viewed and drops overall progress back to 0.
    await group.brief.viewedToggle("App name test").markNotViewed();
    await expect(appCard).toBeUnviewedAndExpanded();
    await expect(group.sidebar.groupNamed("App export")).toHaveAttribute(
      "aria-label",
      /All files viewed/,
    );
    await expect(group.header.viewedProgress).toHaveCount(0);

    // The `v` shortcut toggles only the current group's hunk of src/app.ts.
    await group.gotoGroup(MIXED_GROUP_APP);
    await expect(appCard).toBeViewedAndCollapsed();
    await group.pressKey("v");
    await expect(appCard).toBeUnviewedAndExpanded();
    await group.pressKey("v");
    await expect(appCard).toBeViewedAndCollapsed();
    await group.gotoGroup(MIXED_GROUP_APP_TEST);
    await expect(appCard).toBeUnviewedAndExpanded();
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
  const group = await GroupPage.open(page, MIXED_GROUP_IMAGES);
  const { filesPane } = group;
  await expect(filesPane.resizeHandle).toHaveCount(0);

  // Shrinking viewport height so the same group overflows makes the handle appear automatically.
  await page.setViewportSize({ width: 1440, height: 460 });
  await expect(filesPane.resizeHandle).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(filesPane.resizeHandle).toHaveCount(0);

  // Malformed localStorage falls back cleanly to auto sizing without errors.
  await filesPane.setStoredRatio("not-a-number");
  await group.gotoGroup(MIXED_GROUP_MOVE);
  await expect(filesPane.resizeHandle).toBeVisible();

  const initialFilesHeight = await filesPane.height();
  const initialBriefHeight = await filesPane.briefHeight();
  expect(initialFilesHeight).toBeGreaterThanOrEqual(120);

  // Drag handle upward by 240px: files grows, brief shrinks and scrolls.
  await filesPane.dragResizeHandleBy(-240, 8);
  const expandedFilesHeight = await filesPane.height();
  const shrunkBriefHeight = await filesPane.briefHeight();
  expect(expandedFilesHeight).toBeGreaterThan(initialFilesHeight + 180);
  expect(shrunkBriefHeight).toBeLessThan(initialBriefHeight - 180);
  expect(shrunkBriefHeight).toBeGreaterThanOrEqual(MIN_BRIEF_PX - 2);
  expect(await filesPane.isBriefScrollable()).toBe(true);
  expect(await filesPane.storedRatio()).not.toBeNull();

  await group.reload();
  await expect(filesPane.resizeHandle).toBeVisible();
  expect(Math.abs((await filesPane.height()) - expandedFilesHeight)).toBeLessThanOrEqual(4);

  // Visiting a short 3-file group does not stretch it to the persisted height, and returning restores it.
  await group.gotoGroup(MIXED_GROUP_IMAGES);
  await expect(filesPane.resizeHandle).toHaveCount(0);
  expect(await filesPane.height()).toBeLessThan(expandedFilesHeight - 100);

  await group.gotoGroup(MIXED_GROUP_MOVE);
  await expect(filesPane.resizeHandle).toBeVisible();
  expect(Math.abs((await filesPane.height()) - expandedFilesHeight)).toBeLessThanOrEqual(4);

  // Double-click resets to automatic height and clears localStorage.
  await filesPane.resetByDoubleClick();
  expect(Math.abs((await filesPane.height()) - initialFilesHeight)).toBeLessThanOrEqual(4);
  expect(await filesPane.storedRatio()).toBeNull();

  // Drag up then drag all the way back down to the bottom stop clears localStorage back to auto.
  await filesPane.dragResizeHandleBy(-180, 6);
  expect(await filesPane.storedRatio()).not.toBeNull();

  await filesPane.dragResizeHandleBy(300, 6);
  expect(await filesPane.storedRatio()).toBeNull();
  expect(Math.abs((await filesPane.height()) - initialFilesHeight)).toBeLessThanOrEqual(4);

  // Keyboard resize: ArrowUp grows, End jumps to max while keeping brief >= MIN_BRIEF_PX, Enter resets.
  const initialSlider = await filesPane.sliderValues();
  expect(initialSlider.max).toBeGreaterThan(initialSlider.min);

  await filesPane.pressResizeKey("ArrowUp");
  expect((await filesPane.sliderValues()).now).toBeGreaterThan(initialSlider.min);

  await filesPane.pressResizeKey("End");
  expect((await filesPane.sliderValues()).now).toBe(initialSlider.max);
  expect(await filesPane.briefHeight()).toBeGreaterThanOrEqual(MIN_BRIEF_PX - 2);

  await filesPane.pressResizeKey("ArrowDown");
  expect((await filesPane.sliderValues()).now).toBeLessThan(initialSlider.max);

  await filesPane.pressResizeKey("Enter");
  expect((await filesPane.sliderValues()).now).toBe(initialSlider.min);
  expect(await filesPane.storedRatio()).toBeNull();

  await expect(group).toHaveNoHorizontalOverflow();
});

test.describe("900px viewport layout", () => {
  test.use({ viewport: { width: 900, height: 900 } });

  test("overview, code group, and markdown group have no horizontal overflow at 900px", async ({
    page,
  }) => {
    const app = new ReviewAppPage(page);
    for (const hash of ["#overview", groupHash(MIXED_GROUP_APP), groupHash(MIXED_GROUP_GUIDE)]) {
      await app.gotoHash(hash);
      await expect(app).toHaveNoHorizontalOverflow();
    }
  });
});

test.describe(() => {
  test.use(PHONE);

  test("text fields are at least 16px on a touch screen", async ({ page }) => {
    const group = await GroupPage.open(page, MIXED_GROUP_APP);
    await group.brief.startCommentOn("Why");
    await expect(group.composer.textarea).toBeVisible();
    await expect(group).toHaveTouchSafeInputs(16);
  });

  test("the phone Groups sheet opens, picks a group, and closes", async ({ page }) => {
    const overview = await OverviewPage.open(page);
    await overview.mobile.openGroups();
    await expect(overview.mobile.groupsSheet).toBeVisible();
    await overview.mobile.pickGroup("Remove legacy");
    await expect(overview.mobile.groupsSheet).toBeHidden();
    await expect(page).toHaveURL(groupHashPattern(MIXED_GROUP_LEGACY));

    await overview.mobile.openDisplayMenu();
    await expect(overview.mobile.refreshMenuItem).toHaveCount(0);
    await overview.mobile.closeDisplayMenu();

    await overview.mobile.openGroups();
    await expect(overview.mobile.groupsSheet).toBeVisible();
    await overview.mobile.closeGroups();
    await expect(overview.mobile.groupsSheet).toBeHidden();
  });

  test("overview attention toggle and group viewed toggle keep 44px phone tap targets without overlapping titles", async ({
    page,
  }) => {
    const overview = await OverviewPage.open(page);
    const appRow = overview.groups.named("App export");
    const mechRow = overview.groups.named("File move and copy");

    const [appLinkBox, attentionBox, mechLinkBox, viewedBox] = await Promise.all([
      appRow.titleLink.boundingBox(),
      appRow.attentionToggle("A contract to check").boundingBox(),
      mechRow.titleLink.boundingBox(),
      mechRow.viewedToggle.markViewedCheckbox.boundingBox(),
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
    await appRow.clickSummaryText("changes name from alpha to beta");
    await expect(page).toHaveURL(groupHashPattern(MIXED_GROUP_APP));
  });

  test("rendered Markdown comment button works on a touch screen without overflow", async ({
    page,
  }) => {
    const group = await GroupPage.open(page, MIXED_GROUP_GUIDE);
    const guide = group.markdownFiles.named("docs/guide.md");
    const betaLine = guide.block({ tone: "add", lines: "8" });
    await expect(betaLine.commentButton).toBeVisible();
    await betaLine.tapComment();
    await expect(group.composer.textarea).toBeVisible();
    await expect(group).toHaveTouchSafeInputs(16);
    await expect(group).toHaveNoHorizontalOverflow();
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
      await ReviewAppPage.recordFirstFramePaints(page);
      const overview = await OverviewPage.open(page);
      expect(await overview.firstFramePaints()).toBe(THEME_BACKGROUND);
    });
  });
}

test("blame of an empty file shows no stamps and no error", async ({ page }) => {
  await page.route("**/api/blame/new/src/app.ts.json", (route) =>
    route.fulfill({ json: { runs: [], content: "" } satisfies ApiBlame }),
  );
  const group = await GroupPage.open(page, MIXED_GROUP_APP);
  await group.files.first.openInInspector();
  await group.inspector.waitForCode();
  await group.inspector.switchMode("Blame");
  await expect(group.inspector).toShowEmptyBlame();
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

  const group = await GroupPage.open(page, MIXED_GROUP_APP);
  await group.waitForCode();
  await group.files.first.openInInspector();
  await group.inspector.switchMode("Blame");
  await expect(group.inspector).toShowMissingBlameExportMessage();

  await group.inspector.switchMode("File");
  await group.inspector.waitForCode();

  // Also verify JSON `{ error: "not found" }` (what `startStaticSite` returns).
  await page.unroute("**/api/blame/**");
  await page.route("**/api/blame/**", (route) =>
    route.fulfill({
      status: 404,
      contentType: "application/json",
      body: JSON.stringify({ error: "not found" }),
    }),
  );
  await group.inspector.switchMode("Blame");
  await expect(group.inspector).toShowMissingBlameExportMessage();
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

  const expectApiStatuses = async (expected: Record<string, number[]>) => {
    for (const [pathname, statuses] of Object.entries(expected)) {
      await expect.poll(() => apiHits.get(pathname), pathname).toEqual(statuses);
    }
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
    const group = await GroupPage.open(page, "all", { baseUrl });
    await group.waitForCode();
    const shotCard = group.imageFiles.named("shot.png");
    const keepCard = group.imageFiles.named("keep.png");
    const guideCard = group.markdownFiles.named("guide.md");
    const codeCard = group.files.named("a.ts");

    await expect(page.getByRole("button", { name: "Refresh" })).toHaveCount(0);
    expect(await group.allText()).toContain("VERSION_ONE");
    await expect(shotCard.baseImage).toHaveSolidColor(BLUE);
    await expect(shotCard.headImage).toHaveSolidColor(RED);
    await expect(keepCard.headImage).toHaveSolidColor(GREEN);
    await expect(page.getByText("Version one docs.")).toBeVisible();
    await expect(guideCard.inlineImage("Shot")).toHaveSolidColor(RED);

    // Pixel diff mode computes the diff cleanly against the loaded image URLs.
    await shotCard.switchCompareMode("Pixel diff");
    await expect(shotCard.root.getByText("1,024 of 1,024 pixels differ")).toBeVisible();
    await shotCard.switchCompareMode("Side by side");

    // Open File Inspector on both image and text so their responses enter browser cache before reload.
    await shotCard.openInInspector();
    await expect(group.inspector.image("Head", "shot.png")).toHaveSolidColor(RED);
    await group.inspector.close();
    await codeCard.openInInspector();
    await group.inspector.waitForCode();
    expect(await group.allText()).toContain("VERSION_ONE");
    await group.inspector.close();

    apiHits.clear();
    await group.pressKey("r");
    await group.waitFrames(3);
    expect([...apiHits.keys()]).toEqual([]);

    activeSite = site2;
    await group.reload({ waitForPaths: ["/api/review.json", "/api/hunks/all.json"] });
    await group.waitForCode();
    expect(await group.allText()).toContain("VERSION_TWO");
    expect(await group.allText()).not.toContain("VERSION_ONE");
    await expect(shotCard.baseImage).toHaveSolidColor(BLUE);
    await expect(shotCard.headImage).toHaveSolidColor(GREEN);
    await expect(keepCard.headImage).toHaveSolidColor(GREEN);
    await expect(page.getByText("Version two docs.")).toBeVisible();
    await expect(guideCard.inlineImage("Shot")).toHaveSolidColor(GREEN);
    // Changed files returned 200; unchanged files revalidated with 304 without full re-download.
    await expectApiStatuses({
      "/api/files/new/a.ts.json": [200],
      "/api/files/old/a.ts.json": [304],
      "/api/images/new/shot.png": [200],
      "/api/images/old/shot.png": [304],
      "/api/images/new/keep.png": [304],
    });

    // File Inspector also shows updated payloads after reload.
    await shotCard.openInInspector();
    await expect(group.inspector.image("Head", "shot.png")).toHaveSolidColor(GREEN);
    await group.inspector.close();
    await codeCard.openInInspector();
    await group.inspector.waitForCode();
    expect(await group.allText()).toContain("VERSION_TWO");
    await group.inspector.close();

    // Reload when nothing changed: every API payload revalidates with 304.
    apiHits.clear();
    await group.reload({ waitForPaths: ["/api/review.json", "/api/hunks/all.json"] });
    await group.waitForCode();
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
    const group = await GroupPage.open(page, review.groups[0]!.id, { baseUrl: server.url });
    const guideCard = group.files.named("GUIDE.txt");
    await expect(guideCard.root).toHaveCount(1);
    await expect(guideCard.root.getByText("second old line")).toBeVisible();
    await expect(guideCard.root.getByText("notes.md")).toBeVisible();
    await expect(group.files.named("marker.txt").root).toContainText("Added empty file");
    await expect(group.files.named("run.sh").root).toContainText("Mode 100644 → 100755");
    await expect(group.files.named("notes.md").root.getByText("The reason.")).toBeVisible();

    const changes = await ChangesPage.open(page, { baseUrl: server.url });
    await expect(page.getByText("New file note.")).toBeVisible();
    await expect(page.getByText("Old file note.")).toBeVisible();
    await expect(changes.unchangedNotice).toHaveCount(0);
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

async function mockMarkdownFileRoute(
  page: Page,
  options: {
    groupId: string;
    oldContent: string;
    newContent: string;
    diffBody: readonly string[];
    complete?: boolean;
  },
): Promise<void> {
  const { groupId, oldContent, newContent, diffBody, complete = true } = options;
  let oldNum = 1;
  let newNum = 1;
  const lines = diffBody.map((raw) => {
    const text = raw.slice(1);
    if (raw.startsWith("+")) {
      return { kind: "add" as const, oldNumber: null, newNumber: newNum++, text };
    }
    if (raw.startsWith("-")) {
      return { kind: "del" as const, oldNumber: oldNum++, newNumber: null, text };
    }
    return { kind: "ctx" as const, oldNumber: oldNum++, newNumber: newNum++, text };
  });
  const header = `@@ -1,${oldNum - 1} +1,${newNum - 1} @@`;
  const patch = `diff --git a/README.md b/README.md\n--- a/README.md\n+++ b/README.md\n${header}\n${diffBody.join("\n")}\n`;

  await page.route("**/api/files/old/README.md.json", (route) =>
    route.fulfill({ json: { path: "README.md", side: "old", content: oldContent } }),
  );
  await page.route("**/api/files/new/README.md.json", (route) =>
    route.fulfill({ json: { path: "README.md", side: "new", content: newContent } }),
  );
  await page.route(`**/api/hunks/${groupId}.json`, (route) => {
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
    return route.fulfill({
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
            complete,
            hunks: [hunk],
          },
        ],
      },
    });
  });
}
