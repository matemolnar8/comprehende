import type { Locator, Page } from "@playwright/test";
import { escapeRegExp } from "../fixtures.ts";

export class SidebarComponent {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  groupNamed(title: string): Locator {
    return this.page.getByRole("link", { name: new RegExp(`^${escapeRegExp(title)},`) });
  }
}
