import { test, type Locator, type Page } from "@playwright/test";
import { FILES_PANE_RATIO_KEY } from "../../src/ui/lib/files-pane.ts";
import { frames } from "../fixtures.ts";

export class FilesPaneComponent {
  readonly kind = "files-pane" as const;
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  get nav(): Locator {
    return this.page.locator("aside nav");
  }

  get briefPane(): Locator {
    return this.page.locator("aside .overflow-y-auto").first();
  }

  get resizeHandle(): Locator {
    return this.page.getByRole("separator", { name: "Resize files section" });
  }

  async height(): Promise<number> {
    const box = await this.nav.boundingBox();
    if (box === null) throw new Error("Files pane nav has no bounding box");
    return box.height;
  }

  async briefHeight(): Promise<number> {
    const box = await this.briefPane.boundingBox();
    if (box === null) throw new Error("Brief pane has no bounding box");
    return box.height;
  }

  async isBriefScrollable(): Promise<boolean> {
    return this.briefPane.evaluate((el) => el.scrollHeight > el.clientHeight);
  }

  async storedRatio(): Promise<string | null> {
    return this.page.evaluate((key) => localStorage.getItem(key), FILES_PANE_RATIO_KEY);
  }

  async setStoredRatio(raw: string): Promise<void> {
    await test.step(`Set stored files pane ratio to "${raw}"`, async () => {
      await this.page.evaluate(([key, value]) => localStorage.setItem(key, value), [
        FILES_PANE_RATIO_KEY,
        raw,
      ] as const);
    });
  }

  async sliderValues(): Promise<{ min: number; max: number; now: number }> {
    const [min, max, now] = await Promise.all([
      this.resizeHandle.getAttribute("aria-valuemin"),
      this.resizeHandle.getAttribute("aria-valuemax"),
      this.resizeHandle.getAttribute("aria-valuenow"),
    ]);
    return { min: Number(min), max: Number(max), now: Number(now) };
  }

  /** Drags the horizontal separator vertically by `deltaY` (negative grows the files pane). */
  async dragResizeHandleBy(deltaY: number, steps = 8): Promise<void> {
    const direction = deltaY < 0 ? `up ${Math.abs(deltaY)}px` : `down ${deltaY}px`;
    await test.step(`Drag files resize handle ${direction}`, async () => {
      const box = await this.resizeHandle.boundingBox();
      if (box === null) throw new Error("Resize handle has no bounding box");
      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      await this.page.mouse.move(cx, cy);
      await this.page.mouse.down();
      await this.page.mouse.move(cx, cy + deltaY, { steps });
      await this.page.mouse.up();
      await frames(this.page, 2);
    });
  }

  async resetByDoubleClick(): Promise<void> {
    await test.step("Double-click files resize handle to reset", async () => {
      await this.resizeHandle.dblclick();
      await frames(this.page, 2);
    });
  }

  async pressResizeKey(key: "ArrowUp" | "ArrowDown" | "End" | "Enter"): Promise<void> {
    await test.step(`Press ${key} on files resize handle`, async () => {
      await this.resizeHandle.focus();
      await this.page.keyboard.press(key);
      await frames(this.page, 1);
    });
  }
}
