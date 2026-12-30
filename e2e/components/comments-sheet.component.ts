import { test, type Locator, type Page } from "@playwright/test";

export type PromptMode = "full" | "comments";

export class CommentsSheetComponent {
  readonly kind = "comments-sheet" as const;
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  get dialog(): Locator {
    return this.page.getByRole("dialog", { name: "Your comments" });
  }

  get fullModeButton(): Locator {
    return this.dialog.getByRole("button", { name: "Full", exact: true });
  }

  get commentsOnlyButton(): Locator {
    return this.dialog.getByRole("button", { name: "Comments only", exact: true });
  }

  get promptToggle(): Locator {
    return this.dialog.getByRole("button", { name: "Prompt", exact: true });
  }

  get promptPreview(): Locator {
    return this.dialog.locator("pre");
  }

  get sendButton(): Locator {
    return this.dialog.getByRole("button", { name: "Send to agent with your comments" });
  }

  get deleteAllButton(): Locator {
    return this.dialog.getByRole("button", { name: "Delete all", exact: true });
  }

  get confirmDeleteDialog(): Locator {
    return this.page.getByRole("alertdialog", { name: "Delete all comments?" });
  }

  trigger(expectedCount?: number): Locator {
    const name =
      expectedCount === undefined ? /^Your comments:/ : `Your comments: ${expectedCount}`;
    return this.page.getByRole("button", { name });
  }

  async open(expectedCount?: number): Promise<void> {
    const label =
      expectedCount === undefined
        ? "Open Your comments sheet"
        : `Open Your comments sheet (${expectedCount})`;
    await test.step(label, async () => {
      await this.trigger(expectedCount).click();
    });
  }

  async close(): Promise<void> {
    await test.step("Close Your comments sheet", async () => {
      await this.page.keyboard.press("Escape");
    });
  }

  async togglePromptPreview(): Promise<void> {
    await test.step("Toggle comments prompt preview", async () => {
      await this.promptToggle.click();
    });
  }

  async setPromptMode(mode: PromptMode): Promise<void> {
    const label = mode === "full" ? "Full" : "Comments only";
    await test.step(`Switch comments prompt mode to ${label}`, async () => {
      await (mode === "full" ? this.fullModeButton : this.commentsOnlyButton).click();
    });
  }

  async sendToAgent(): Promise<void> {
    await test.step("Copy comments prompt for agent", async () => {
      await this.sendButton.click();
    });
  }

  async deleteAll(options: { confirm: boolean }): Promise<void> {
    const action = options.confirm ? "Confirm delete all comments" : "Cancel delete all comments";
    await test.step(action, async () => {
      await this.deleteAllButton.click();
      await this.confirmDeleteDialog.waitFor({ state: "visible" });
      const buttonName = options.confirm ? "Delete all" : "Cancel";
      await this.confirmDeleteDialog.getByRole("button", { name: buttonName, exact: true }).click();
    });
  }
}
