import { test, type Locator, type Page } from "@playwright/test";

export type DiffLayout = "Unified" | "Split";

export class HeaderComponent {
  readonly kind = "header" as const;
  readonly page: Page;
  readonly root: Locator;

  constructor(page: Page) {
    this.page = page;
    this.root = page.locator("header").first();
  }

  get wrapButton(): Locator {
    return this.root.getByRole("button", { name: "Wrap", exact: true });
  }

  get viewedProgress(): Locator {
    return this.root.locator('[role="status"]');
  }

  async isWrapPressed(): Promise<boolean> {
    return (await this.wrapButton.getAttribute("aria-pressed")) === "true";
  }

  async setDiffLayout(layout: DiffLayout): Promise<void> {
    await test.step(`Switch diff layout to ${layout}`, async () => {
      await this.root.getByRole("button", { name: layout, exact: true }).click();
    });
  }
}
