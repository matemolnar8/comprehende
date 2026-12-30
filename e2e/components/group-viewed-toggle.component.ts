import { test, type Locator, type Page } from "@playwright/test";

/** Shared "Mark <group> as viewed" toggle rendered in Overview rows and Group headers. */
export class GroupViewedToggleComponent {
  readonly kind = "group-viewed-toggle" as const;
  readonly root: Locator | Page;
  readonly groupTitle: string;

  constructor(root: Locator | Page, groupTitle: string) {
    this.root = root;
    this.groupTitle = groupTitle;
  }

  get markViewedCheckbox(): Locator {
    return this.root.getByRole("checkbox", { name: `Mark ${this.groupTitle} as viewed` });
  }

  get markNotViewedCheckbox(): Locator {
    return this.root.getByRole("checkbox", { name: `Mark ${this.groupTitle} as not viewed` });
  }

  async markViewed(): Promise<void> {
    await test.step(`Mark group "${this.groupTitle}" as viewed`, async () => {
      await this.markViewedCheckbox.click();
    });
  }

  async markNotViewed(): Promise<void> {
    await test.step(`Mark group "${this.groupTitle}" as not viewed`, async () => {
      await this.markNotViewedCheckbox.click();
    });
  }
}
