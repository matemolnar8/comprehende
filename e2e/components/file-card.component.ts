import { test, type Locator, type Page } from "@playwright/test";
import { escapeRegExp, frames } from "../fixtures.ts";
import { CommentComposerComponent } from "./comment-composer.component.ts";

export type ImageCompareMode = "Side by side" | "Slider" | "Pixel diff";
export type MarkdownViewMode = "Rendered" | "Source";
export type MarkdownTone = "add" | "del" | "context";

export class CodeDiffComponent {
  readonly kind = "code-diff" as const;
  readonly page: Page;
  readonly root: Locator;

  constructor(page: Page, root: Locator) {
    this.page = page;
    this.root = root;
  }

  line(lineNumber: number, options?: { lineType?: string }): Locator {
    const selector =
      options?.lineType === undefined
        ? `[data-line="${lineNumber}"]`
        : `[data-line-type="${options.lineType}"][data-line="${lineNumber}"]`;
    return this.root.locator(selector).first();
  }

  async addCommentOnLine(
    lineNumber: number,
    body: string,
    options?: { lineType?: string },
  ): Promise<void> {
    await test.step(`Add comment on code line ${lineNumber}`, async () => {
      await this.line(lineNumber, options).hover();
      await frames(this.page, 2);
      await this.root.locator("[data-utility-button]:visible").first().click();
      const composer = new CommentComposerComponent(this.page);
      await composer.root.waitFor({ state: "visible" });
      await composer.type(body);
      await composer.submit();
    });
  }
}

export class FileCardComponent {
  readonly kind: "file-card" | "image-file-card" | "markdown-file-card" = "file-card";
  readonly page: Page;
  readonly root: Locator;
  readonly label: string;

  constructor(page: Page, root: Locator, label: string) {
    this.page = page;
    this.root = root;
    this.label = label;
  }

  get header(): Locator {
    return this.root.locator("header").first();
  }

  get viewedCheckbox(): Locator {
    return this.root.getByRole("checkbox", { name: "Viewed", exact: true });
  }

  get collapseButton(): Locator {
    return this.root.getByRole("button", { name: "Collapse file" });
  }

  get expandButton(): Locator {
    return this.root.getByRole("button", { name: "Expand file" });
  }

  get openFileButton(): Locator {
    return this.root.getByRole("button", { name: /open file/i }).first();
  }

  async toggleViewed(): Promise<void> {
    await test.step(`Toggle viewed on ${this.label}`, async () => {
      await this.viewedCheckbox.click();
    });
  }

  async openInInspector(): Promise<void> {
    await test.step(`Open ${this.label} in inspector`, async () => {
      await this.openFileButton.click();
    });
  }
}

export class ImageFileCardComponent extends FileCardComponent {
  override readonly kind = "image-file-card" as const;

  get baseImage(): Locator {
    return this.root.locator('img[alt="Base"]');
  }

  get headImage(): Locator {
    return this.root.locator('img[alt="Head"]');
  }

  get slider(): Locator {
    return this.root.getByRole("slider", { name: "Drag to compare" });
  }

  /** The image stage frame containing the overlapping Base/Head layers in slider mode. */
  get stageFrame(): Locator {
    return this.baseImage.locator("xpath=../..");
  }

  async switchCompareMode(mode: ImageCompareMode): Promise<void> {
    await test.step(`Switch ${this.label} compare mode to ${mode}`, async () => {
      await this.root.getByRole("button", { name: mode, exact: true }).click();
    });
  }

  async moveSliderToEnd(): Promise<void> {
    await test.step(`Move ${this.label} comparison slider to end`, async () => {
      await this.slider.focus();
      await this.page.keyboard.press("End");
    });
  }
}

export type MarkdownBlockQuery = {
  tone: MarkdownTone;
  lines: string;
  side?: "old" | "new";
};

function commentLabelForLines(
  lines: string,
  side: "old" | "new" | undefined,
  tone: MarkdownTone,
): string {
  const isBase = side === "old" || tone === "del";
  const range = lines.includes("-");
  const formatted = lines.replace("-", "–");
  if (isBase) {
    return range ? `Comment on base lines ${formatted}` : `Comment on base line ${formatted}`;
  }
  return range ? `Comment on lines ${formatted}` : `Comment on line ${formatted}`;
}

export class MarkdownBlockComponent {
  readonly page: Page;
  readonly root: Locator;
  readonly buttonName: string;
  readonly composer: CommentComposerComponent;

  constructor(page: Page, root: Locator, buttonName: string) {
    this.page = page;
    this.root = root;
    this.buttonName = buttonName;
    this.composer = new CommentComposerComponent(page, root);
  }

  get commentButton(): Locator {
    return this.root.getByRole("button", { name: this.buttonName });
  }

  async startComment(): Promise<void> {
    await test.step(this.buttonName, async () => {
      await this.root.hover();
      await this.commentButton.click();
    });
  }

  async tapComment(): Promise<void> {
    await test.step(`Tap ${this.buttonName}`, async () => {
      await this.commentButton.tap();
    });
  }

  async extendCommentRange(): Promise<void> {
    await test.step(`Shift+click ${this.buttonName} to extend range`, async () => {
      await this.root.hover();
      await this.commentButton.click({ modifiers: ["Shift"] });
    });
  }

  async addComment(body: string): Promise<void> {
    await test.step(`${this.buttonName} and save`, async () => {
      await this.startComment();
      await this.composer.type(body);
      await this.composer.submit();
    });
  }

  async editComment(updatedBody: string): Promise<void> {
    await test.step(`Edit comment on ${this.buttonName}`, async () => {
      await this.root.getByRole("button", { name: "Edit comment" }).click();
      await this.composer.fill(updatedBody);
      await this.composer.saveEdit();
    });
  }

  async deleteComment(): Promise<void> {
    await test.step(`Delete comment on ${this.buttonName}`, async () => {
      await this.root.getByRole("button", { name: "Delete comment" }).click();
    });
  }
}

export class MarkdownTableRowComponent {
  readonly page: Page;
  readonly root: Locator;
  readonly commentRow: Locator;
  readonly line: number;
  readonly buttonName: string;

  constructor(page: Page, cardRoot: Locator, tone: MarkdownTone, line: number) {
    this.page = page;
    this.line = line;
    this.buttonName = commentLabelForLines(String(line), undefined, tone);
    const rowSelector = `[data-md-tone="${tone}"] tr[data-md-row-lines="${line}"]`;
    this.root = cardRoot.locator(rowSelector);
    this.commentRow = cardRoot.locator(`${rowSelector} + tr[data-md-comment-row]`);
  }

  async startComment(): Promise<void> {
    await test.step(`Start comment on Markdown table row line ${this.line}`, async () => {
      await this.root.hover();
      await this.root.getByRole("button", { name: this.buttonName }).click();
    });
  }
}

export class CodeDiffCollection {
  readonly page: Page;
  readonly containers: Locator;

  constructor(page: Page, containers: Locator) {
    this.page = page;
    this.containers = containers;
  }

  get first(): CodeDiffComponent {
    return new CodeDiffComponent(this.page, this.containers.first());
  }

  at(index: number): CodeDiffComponent {
    return new CodeDiffComponent(this.page, this.containers.nth(index));
  }
}

export class MarkdownFileCardComponent extends FileCardComponent {
  override readonly kind = "markdown-file-card" as const;

  block(query: MarkdownBlockQuery): MarkdownBlockComponent {
    const sideAttr = query.side === undefined ? "" : `[data-md-side="${query.side}"]`;
    const cell = this.root.locator(
      `[data-md-tone="${query.tone}"]${sideAttr}[data-md-lines="${query.lines}"]`,
    );
    return new MarkdownBlockComponent(
      this.page,
      cell,
      commentLabelForLines(query.lines, query.side, query.tone),
    );
  }

  tableRow(query: { tone: MarkdownTone; line: number }): MarkdownTableRowComponent {
    return new MarkdownTableRowComponent(this.page, this.root, query.tone, query.line);
  }

  get codeBlocks(): CodeDiffCollection {
    return new CodeDiffCollection(this.page, this.root.locator("diffs-container"));
  }

  get renderedViewButton(): Locator {
    return this.root.getByRole("button", { name: "Rendered", exact: true });
  }

  get sourceViewButton(): Locator {
    return this.root.getByRole("button", { name: "Source", exact: true });
  }

  inlineImage(alt: string): Locator {
    return this.root.getByRole("img", { name: alt, exact: true });
  }

  detailsSummary(text: string): Locator {
    return this.root.locator("details summary", { hasText: text });
  }

  async switchView(mode: MarkdownViewMode): Promise<void> {
    await test.step(`Switch ${this.label} to ${mode} view`, async () => {
      await (mode === "Rendered" ? this.renderedViewButton : this.sourceViewButton).click();
    });
  }
}

export class FileCardCollection<T extends FileCardComponent> {
  readonly page: Page;
  readonly articles: Locator;
  private readonly create: (page: Page, root: Locator, label: string) => T;

  constructor(page: Page, create: (page: Page, root: Locator, label: string) => T) {
    this.page = page;
    this.articles = page.locator("article");
    this.create = create;
  }

  /** Matches a file card by full path (`src/app.ts`) or basename (`app.ts`) against its header filename button. */
  named(pathOrName: string): T {
    // HunkView splits dir and "/basename" across flex spans, so the button's accessible name inserts a space before the final "/".
    const lastSlash = pathOrName.lastIndexOf("/");
    const pathPattern =
      lastSlash === -1
        ? escapeRegExp(pathOrName)
        : `${escapeRegExp(pathOrName.slice(0, lastSlash))}\\s?/${escapeRegExp(pathOrName.slice(lastSlash + 1))}`;
    const pattern = new RegExp(`(?:^|/|\\s)${pathPattern}$`);
    const match = this.articles.filter({
      has: this.page.locator("header").getByRole("button", { name: pattern }),
    });
    return this.create(this.page, match, pathOrName);
  }

  get first(): T {
    return this.create(this.page, this.articles.first(), "first file");
  }

  at(index: number): T {
    return this.create(this.page, this.articles.nth(index), `file #${index}`);
  }
}
