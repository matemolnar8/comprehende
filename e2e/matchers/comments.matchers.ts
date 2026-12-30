import { expect as baseExpect } from "@playwright/test";
import type { CommentComposerComponent } from "../components/comment-composer.component.ts";
import type { CommentsSheetComponent, PromptMode } from "../components/comments-sheet.component.ts";
import { runExpectation } from "./runner.ts";

export const commentsExpect = baseExpect.extend({
  async toBeOpenFor(
    composer: CommentComposerComponent,
    targetLabel: string,
    options?: { draft?: string },
  ) {
    return runExpectation(this, "toBeOpenFor", async (timeout) => {
      await baseExpect(composer.root).toHaveCount(1, { timeout });
      await baseExpect(composer.root).toBeVisible({ timeout });
      await baseExpect(composer.root).toContainText(targetLabel, { timeout });
      if (options?.draft !== undefined) {
        await baseExpect(composer.textarea).toHaveValue(options.draft, { timeout });
      }
    });
  },

  async toKeepControlsWithinBounds(composer: CommentComposerComponent) {
    return runExpectation(this, "toKeepControlsWithinBounds", async (timeout) => {
      await baseExpect(composer.root).toBeVisible({ timeout });
      const overflow = await composer.root.evaluate((box) => {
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
      baseExpect(overflow, "Composer controls overflowed their box").toEqual([]);
    });
  },

  async toListTargets(sheet: CommentsSheetComponent, labels: readonly string[]) {
    return runExpectation(this, "toListTargets", async (timeout) => {
      await baseExpect(sheet.dialog).toBeVisible({ timeout });
      for (const label of labels) {
        await baseExpect(sheet.dialog.locator("code", { hasText: label }).first()).toBeVisible({
          timeout,
        });
      }
    });
  },

  async toShowPromptMode(
    sheet: CommentsSheetComponent,
    mode: PromptMode,
    options?: { commentBody?: string },
  ) {
    return runExpectation(this, "toShowPromptMode", async (timeout) => {
      await baseExpect(sheet.fullModeButton).toHaveAttribute(
        "aria-pressed",
        mode === "full" ? "true" : "false",
        { timeout },
      );
      await baseExpect(sheet.commentsOnlyButton).toHaveAttribute(
        "aria-pressed",
        mode === "comments" ? "true" : "false",
        { timeout },
      );
      if (options?.commentBody !== undefined) {
        const preview = sheet.promptPreview;
        if (mode === "full") {
          await baseExpect(preview).toContainText("I reviewed this git change", { timeout });
          await baseExpect(preview).toContainText("## Pin", { timeout });
        } else {
          await baseExpect(preview).not.toContainText("I reviewed this git change", { timeout });
          await baseExpect(preview).not.toContainText("## Pin", { timeout });
          await baseExpect(preview).not.toContainText("## Comments", { timeout });
          await baseExpect(preview).toContainText("### 1.", { timeout });
        }
        await baseExpect(preview).toContainText(options.commentBody, { timeout });
      }
    });
  },

  async toHaveCopiedPrompt(sheet: CommentsSheetComponent, mode: PromptMode, commentBody: string) {
    return runExpectation(this, "toHaveCopiedPrompt", async (timeout) => {
      const readClipboard = () => sheet.page.evaluate(() => navigator.clipboard.readText());
      if (mode === "full") {
        await baseExpect.poll(readClipboard, { timeout }).toContain("I reviewed this git change");
        const copied = await readClipboard();
        baseExpect(copied).toContain("## Pin");
        baseExpect(copied).toContain(commentBody);
      } else {
        await baseExpect.poll(readClipboard, { timeout }).toMatch(/^### 1\. /);
        const copied = await readClipboard();
        baseExpect(copied).not.toContain("I reviewed this git change");
        baseExpect(copied).not.toContain("## Pin");
        baseExpect(copied).not.toContain("## Comments");
        baseExpect(copied).toContain(commentBody);
      }
    });
  },
});
