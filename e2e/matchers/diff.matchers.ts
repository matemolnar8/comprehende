import { expect as baseExpect, type Locator } from "@playwright/test";
import { decodePng } from "../../src/test/png.ts";
import type {
  CodeDiffComponent,
  FileCardComponent,
  ImageFileCardComponent,
} from "../components/file-card.component.ts";
import type { InspectorComponent } from "../components/inspector.component.ts";
import { waitForCode } from "../fixtures.ts";
import { runExpectation } from "./runner.ts";

export type Rgb = readonly [number, number, number];
export type PixelCheck = readonly [x: number, y: number, want: { is: Rgb } | { not: Rgb }];

function near(a: Rgb, b: Rgb): boolean {
  return a.every((value, i) => Math.abs(value - (b[i] ?? 0)) <= 16);
}

export const diffExpect = baseExpect.extend({
  async toBeViewedAndCollapsed(card: FileCardComponent) {
    return runExpectation(this, "toBeViewedAndCollapsed", async (timeout) => {
      await baseExpect(card.viewedCheckbox).toHaveAttribute("aria-checked", "true", { timeout });
      await baseExpect(card.expandButton).toHaveAttribute("aria-expanded", "false", { timeout });
    });
  },

  async toBeUnviewedAndExpanded(card: FileCardComponent) {
    return runExpectation(this, "toBeUnviewedAndExpanded", async (timeout) => {
      await baseExpect(card.viewedCheckbox).toHaveAttribute("aria-checked", "false", { timeout });
      await baseExpect(card.collapseButton).toHaveAttribute("aria-expanded", "true", { timeout });
    });
  },

  async toMatchStageAspectRatio(
    card: ImageFileCardComponent,
    width: number,
    height: number,
    tolerance = 0.02,
  ) {
    return runExpectation(this, "toMatchStageAspectRatio", async (timeout) => {
      await card.root.scrollIntoViewIfNeeded({ timeout });
      await baseExpect(card.root.getByText(`${width} × ${height} px`)).toBeVisible({ timeout });
      const box = await card.headImage.boundingBox();
      if (box === null) {
        throw new Error(`${card.label} missing Head image bounding box`);
      }
      baseExpect(
        Math.abs(box.width / box.height - width / height),
        `${card.label} stage ratio (${box.width}×${box.height} vs ${width}×${height})`,
      ).toBeLessThan(tolerance);
    });
  },

  async toHavePixels(card: ImageFileCardComponent, checks: readonly PixelCheck[]) {
    return runExpectation(this, "toHavePixels", async (timeout) => {
      await card.root.scrollIntoViewIfNeeded({ timeout });
      for (const img of [card.baseImage, card.headImage]) {
        await img.evaluate((el: HTMLImageElement) => el.decode());
      }
      const shot = decodePng(await card.stageFrame.screenshot({ animations: "disabled", timeout }));
      const header = await card.header.innerText();
      for (const [fx, fy, want] of checks) {
        const x = Math.floor(shot.width * fx);
        const y = Math.floor(shot.height * fy);
        const i = (y * shot.width + x) * 4;
        const got: Rgb = [shot.rgba[i] ?? 0, shot.rgba[i + 1] ?? 0, shot.rgba[i + 2] ?? 0];
        const where = `${header} at ${fx},${fy}: ${got.join(",")}`;
        if ("is" in want) {
          baseExpect(near(got, want.is), `${where}, want ${want.is.join(",")}`).toBe(true);
        } else {
          baseExpect(near(got, want.not), `${where}, must not be ${want.not.join(",")}`).toBe(
            false,
          );
        }
      }
    });
  },

  async toHaveSolidColor(image: Locator, want: Rgb) {
    return runExpectation(this, "toHaveSolidColor", async (timeout) => {
      await baseExpect(image).toBeVisible({ timeout });
      await image.scrollIntoViewIfNeeded({ timeout });
      await baseExpect
        .poll(
          async () => {
            await image.evaluate((el: HTMLImageElement) => el.decode());
            const shot = decodePng(await image.screenshot({ animations: "disabled" }));
            const x = Math.floor(shot.width / 2);
            const y = Math.floor(shot.height / 2);
            const i = (y * shot.width + x) * 4;
            const got: Rgb = [shot.rgba[i] ?? 0, shot.rgba[i + 1] ?? 0, shot.rgba[i + 2] ?? 0];
            return near(got, want);
          },
          { timeout, message: `Expected image center pixel near rgb(${want.join(", ")})` },
        )
        .toBe(true);
    });
  },

  async toBeLoadedOutsideCode(image: Locator) {
    return runExpectation(this, "toBeLoadedOutsideCode", async (timeout) => {
      await image.scrollIntoViewIfNeeded({ timeout });
      await image.evaluate(
        (img: HTMLImageElement) => {
          if (img.complete) {
            if (img.naturalWidth === 0) {
              throw new Error(`${img.alt || img.src} failed to load`);
            }
            return;
          }
          return new Promise<void>((resolve, reject) => {
            img.addEventListener("load", () => resolve(), { once: true });
            img.addEventListener(
              "error",
              () => reject(new Error(`${img.alt || img.src} failed to load`)),
              { once: true },
            );
          });
        },
        undefined,
        { timeout },
      );
      const outsideCode = await image.evaluate(
        (img) => img.closest("pre, code") === null,
        undefined,
        { timeout },
      );
      baseExpect(outsideCode, "Expected image to render outside <pre>/<code>").toBe(true);
    });
  },

  async toHaveAlignedGutterLines(diff: CodeDiffComponent, lines: readonly string[]) {
    return runExpectation(this, "toHaveAlignedGutterLines", async (timeout) => {
      // Pierre replaces the gutter DOM once Shiki finishes highlighting in a worker; wait for it
      // and fonts before measuring so no cell handle is detached mid-read.
      await waitForCode(diff.page);
      await diff.page.evaluate(() => document.fonts.ready);
      const lastLine = lines.at(-1);
      if (lastLine !== undefined) {
        await diff.root
          .locator(`[data-column-number="${lastLine}"]`)
          .first()
          .scrollIntoViewIfNeeded({ timeout });
      }
      const cells = await diff.root.evaluate((host, wantedLines) => {
        const root = host.shadowRoot ?? host;
        return wantedLines.map((line) => {
          const el = root.querySelector<HTMLElement>(`[data-column-number="${line}"]`);
          if (el === null) {
            throw new Error(`missing line number cell ${line}`);
          }
          return {
            line,
            right: Math.round(el.getBoundingClientRect().right),
            fits: el.scrollWidth <= el.clientWidth,
          };
        });
      }, lines);
      baseExpect(
        cells.every((cell) => cell.right > 0),
        JSON.stringify(cells),
      ).toBe(true);
      baseExpect(new Set(cells.map((cell) => cell.right)).size, JSON.stringify(cells)).toBe(1);
      baseExpect(
        cells.every((cell) => cell.fits),
        JSON.stringify(cells),
      ).toBe(true);
    });
  },

  async toShowEmptyBlame(inspector: InspectorComponent) {
    return runExpectation(this, "toShowEmptyBlame", async (timeout) => {
      await baseExpect(inspector.root).toHaveAttribute("aria-busy", "false", { timeout });
      await baseExpect(inspector.codeContainers).toHaveCount(1, { timeout });
      await baseExpect(inspector.root.getByText(/^Lines? \d/)).toHaveCount(0, { timeout });
      // Pierre draws one blank line for empty text.
      await baseExpect(inspector.lines).toHaveText([/^\s*$/], { timeout });
    });
  },

  async toShowMissingBlameExportMessage(inspector: InspectorComponent) {
    return runExpectation(this, "toShowMissingBlameExportMessage", async (timeout) => {
      await baseExpect(
        inspector.root.getByText("Blame is not included for this file in this export."),
      ).toBeVisible({ timeout });
      // Page-wide check ensures raw HTML 404 output never leaks anywhere on the page.
      await baseExpect(inspector.page.getByText("404 Not Found")).toHaveCount(0, { timeout });
    });
  },
});
