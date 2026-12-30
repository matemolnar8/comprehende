import { test, type Locator, type Page } from "@playwright/test";
import { waitForCode } from "../fixtures.ts";

export type InspectorMode = "File" | "Blame";

export class InspectorComponent {
  readonly kind = "inspector" as const;
  readonly page: Page;
  readonly root: Locator;

  constructor(page: Page) {
    this.page = page;
    this.root = page.locator(".review-inspector");
  }

  get fileModeButton(): Locator {
    return this.root.getByRole("button", { name: "File", exact: true });
  }

  get blameModeButton(): Locator {
    return this.root.getByRole("button", { name: "Blame", exact: true });
  }

  get codeContainers(): Locator {
    return this.root.locator("diffs-container");
  }

  get lines(): Locator {
    return this.root.locator("[data-line]");
  }

  get inReviewNotice(): Locator {
    return this.root.getByText("Last changed by a commit in this review.");
  }

  image(side: "Base" | "Head", path: string): Locator {
    return this.root.locator(`img[alt="${side} ${path}"]`);
  }

  async switchMode(mode: InspectorMode): Promise<void> {
    await test.step(`Switch inspector mode to ${mode}`, async () => {
      await (mode === "File" ? this.fileModeButton : this.blameModeButton).click();
    });
  }

  async close(): Promise<void> {
    await test.step("Close file inspector", async () => {
      await this.page.keyboard.press("Escape");
    });
  }

  async waitForCode(): Promise<void> {
    await test.step("Wait for inspector code highlighting", async () => {
      await waitForCode(this.page, ".review-inspector diffs-container");
    });
  }
}
