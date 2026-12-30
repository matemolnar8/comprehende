import { test, type Locator, type Page } from "@playwright/test";
import type { ResolvedTheme } from "../../src/ui/lib/theme.ts";
import { GroupViewedToggleComponent } from "../components/group-viewed-toggle.component.ts";
import { GroupPage } from "./group.page.ts";
import { ReviewAppPage, type OpenPageOptions } from "./review-app.page.ts";

export class OverviewGroupRowComponent {
  readonly kind = "overview-group-row" as const;
  readonly page: Page;
  readonly root: Locator;
  readonly title: string;
  readonly viewedToggle: GroupViewedToggleComponent;

  constructor(page: Page, root: Locator, title: string) {
    this.page = page;
    this.root = root;
    this.title = title;
    this.viewedToggle = new GroupViewedToggleComponent(root, title);
  }

  get titleLink(): Locator {
    return this.root.getByRole("link", { name: this.title, exact: true });
  }

  get openInGroupLink(): Locator {
    return this.root.getByRole("link", { name: "Open in group" });
  }

  attentionToggle(label: string): Locator {
    return this.root.getByRole("button", { name: label });
  }

  citation(name: string): Locator {
    return this.root.getByRole("link", { name });
  }

  async toggleAttention(label: string): Promise<void> {
    await test.step(`Toggle "${label}" attention preview on "${this.title}"`, async () => {
      await this.attentionToggle(label).click();
    });
  }

  async openAttentionInGroup(): Promise<GroupPage> {
    return test.step(`Jump from "${this.title}" attention preview into group`, async () => {
      await this.openInGroupLink.click();
      return new GroupPage(this.page);
    });
  }

  /** Clicks the geometric center of a source citation link to verify stretched-link hit testing. */
  async clickCitationCenter(name: string): Promise<void> {
    await test.step(`Click citation ${name} in "${this.title}" summary`, async () => {
      const cite = this.citation(name);
      await cite.waitFor({ state: "visible" });
      const box = await cite.boundingBox();
      if (box === null)
        throw new Error(`Citation "${name}" in "${this.title}" has no bounding box`);
      await this.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    });
  }

  /** Clicks the geometric center of summary text to verify the stretched row link opens the group. */
  async clickSummaryText(text: string): Promise<void> {
    await test.step(`Click summary text in "${this.title}" row`, async () => {
      const box = await this.root.getByText(text).boundingBox();
      if (box === null)
        throw new Error(`Summary text "${text}" in "${this.title}" has no bounding box`);
      await this.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    });
  }
}

export class OverviewGroupCollection {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  named(title: string): OverviewGroupRowComponent {
    const row = this.page
      .locator("main li")
      .filter({ has: this.page.getByRole("link", { name: title, exact: true }) })
      .first();
    return new OverviewGroupRowComponent(this.page, row, title);
  }
}

export class OverviewPage extends ReviewAppPage {
  override readonly kind = "overview" as const;
  readonly groups: OverviewGroupCollection;

  constructor(page: Page, options?: OpenPageOptions) {
    super(page, options);
    this.groups = new OverviewGroupCollection(page);
  }

  static async open(page: Page, options?: OpenPageOptions): Promise<OverviewPage> {
    return test.step("Open Overview page", async () => {
      const overview = new OverviewPage(page, options);
      await overview.gotoHash("#overview");
      return overview;
    });
  }

  static async openThemed(
    page: Page,
    theme: ResolvedTheme,
    options?: OpenPageOptions,
  ): Promise<OverviewPage> {
    return test.step(`Open Overview page (${theme} theme)`, async () => {
      await ReviewAppPage.prepareTheme(page, theme);
      const overview = new OverviewPage(page, options);
      await overview.gotoHash("#overview");
      return overview;
    });
  }
}
