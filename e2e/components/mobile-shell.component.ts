import { test, type Locator, type Page } from "@playwright/test";

export class MobileShellComponent {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  get groupsButton(): Locator {
    return this.page.getByRole("button", { name: "Groups" }).first();
  }

  get groupsSheet(): Locator {
    return this.page.getByRole("dialog", { name: "Groups" });
  }

  get displayButton(): Locator {
    return this.page.getByRole("button", { name: "Display" });
  }

  get refreshMenuItem(): Locator {
    return this.page.getByRole("menuitem", { name: /Refresh/i });
  }

  async openGroups(): Promise<void> {
    await test.step("Open mobile Groups sheet", async () => {
      await this.groupsButton.click();
    });
  }

  async closeGroups(): Promise<void> {
    await test.step("Close mobile Groups sheet", async () => {
      await this.page.keyboard.press("Escape");
    });
  }

  async pickGroup(title: string): Promise<void> {
    await test.step(`Pick group "${title}" from mobile Groups sheet`, async () => {
      await this.groupsSheet.getByText(title).click();
    });
  }

  async openDisplayMenu(): Promise<void> {
    await test.step("Open mobile Display menu", async () => {
      await this.displayButton.click();
    });
  }

  async closeDisplayMenu(): Promise<void> {
    await test.step("Close mobile Display menu", async () => {
      await this.page.keyboard.press("Escape");
    });
  }
}
