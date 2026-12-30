import { test, type Locator, type Page } from "@playwright/test";

export class CommentComposerComponent {
  readonly kind = "comment-composer" as const;
  readonly page: Page;
  readonly root: Locator;

  constructor(page: Page, scope?: Locator) {
    this.page = page;
    this.root = (scope ?? page).locator("[data-composer]");
  }

  get textarea(): Locator {
    return this.root.locator("textarea").first();
  }

  get addButton(): Locator {
    return this.root.getByRole("button", { name: "Add comment" });
  }

  get saveButton(): Locator {
    return this.root.getByRole("button", { name: "Save", exact: true });
  }

  async type(body: string): Promise<void> {
    await test.step("Type comment text", async () => {
      await this.page.keyboard.type(body);
    });
  }

  async fill(body: string): Promise<void> {
    await test.step("Fill comment text", async () => {
      await this.textarea.fill(body);
    });
  }

  async submit(): Promise<void> {
    await test.step("Submit new comment", async () => {
      await this.addButton.click();
    });
  }

  async saveEdit(): Promise<void> {
    await test.step("Save edited comment", async () => {
      await this.saveButton.click();
    });
  }

  async cancel(): Promise<void> {
    await test.step("Cancel comment composer", async () => {
      await this.page.keyboard.press("Escape");
    });
  }
}
