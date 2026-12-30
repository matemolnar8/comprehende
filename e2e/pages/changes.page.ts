import { test, type Locator, type Page } from "@playwright/test";
import { ReviewAppPage, type OpenPageOptions } from "./review-app.page.ts";

export class ChangesPage extends ReviewAppPage {
  override readonly kind = "changes" as const;

  get unchangedNotice(): Locator {
    return this.page.getByText("The review text is the same.");
  }

  static async open(page: Page, options?: OpenPageOptions): Promise<ChangesPage> {
    return test.step("Open What changed page", async () => {
      const changes = new ChangesPage(page, options);
      await changes.gotoHash("#changes");
      return changes;
    });
  }
}
