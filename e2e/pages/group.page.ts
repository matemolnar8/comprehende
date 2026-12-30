import { test, type Locator, type Page } from "@playwright/test";
import type { ResolvedTheme } from "../../src/ui/lib/theme.ts";
import { CommentComposerComponent } from "../components/comment-composer.component.ts";
import {
  CodeDiffComponent,
  FileCardCollection,
  FileCardComponent,
  ImageFileCardComponent,
  MarkdownFileCardComponent,
} from "../components/file-card.component.ts";
import { FilesPaneComponent } from "../components/files-pane.component.ts";
import { GroupViewedToggleComponent } from "../components/group-viewed-toggle.component.ts";
import { escapeRegExp, groupHash } from "../fixtures.ts";
import { ReviewAppPage, type OpenPageOptions } from "./review-app.page.ts";

export class GroupBriefComponent {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  get questionsToggle(): Locator {
    return this.page.getByRole("button", { name: "Questions" });
  }

  viewedToggle(groupTitle: string): GroupViewedToggleComponent {
    return new GroupViewedToggleComponent(this.page, groupTitle);
  }

  attentionClaim(groupId: string): Locator {
    return this.page.locator(`[data-claim="attention:${groupId}"]`);
  }

  citation(name: string): Locator {
    return this.page.getByRole("link", { name }).first();
  }

  commentButtonFor(section: string): Locator {
    return this.page.getByRole("button", {
      name: new RegExp(`^Comment on .*· ${escapeRegExp(section)}$`),
    });
  }

  async startCommentOn(section: string): Promise<void> {
    await test.step(`Start comment on brief section "${section}"`, async () => {
      await this.commentButtonFor(section).click();
    });
  }

  async addCommentOn(section: string, body: string): Promise<void> {
    await test.step(`Add comment on brief section "${section}"`, async () => {
      await this.commentButtonFor(section).click();
      const composer = new CommentComposerComponent(this.page);
      await composer.type(body);
      await composer.submit();
    });
  }

  async toggleQuestions(): Promise<void> {
    await test.step("Toggle Questions disclosure", async () => {
      await this.questionsToggle.click();
    });
  }
}

export class GroupPage extends ReviewAppPage {
  override readonly kind = "group" as const;
  readonly brief: GroupBriefComponent;
  readonly filesPane: FilesPaneComponent;
  readonly files: FileCardCollection<FileCardComponent>;
  /** Caller-checked view over file `<article>` cards that exposes image compare controls. */
  readonly imageFiles: FileCardCollection<ImageFileCardComponent>;
  /** Caller-checked view over file `<article>` cards that exposes rendered Markdown controls. */
  readonly markdownFiles: FileCardCollection<MarkdownFileCardComponent>;

  constructor(page: Page, options?: OpenPageOptions) {
    super(page, options);
    this.brief = new GroupBriefComponent(page);
    this.filesPane = new FilesPaneComponent(page);
    this.files = new FileCardCollection(
      page,
      (p, root, label) => new FileCardComponent(p, root, label),
    );
    this.imageFiles = new FileCardCollection(
      page,
      (p, root, label) => new ImageFileCardComponent(p, root, label),
    );
    this.markdownFiles = new FileCardCollection(
      page,
      (p, root, label) => new MarkdownFileCardComponent(p, root, label),
    );
  }

  static async open(page: Page, groupId: string, options?: OpenPageOptions): Promise<GroupPage> {
    return test.step(`Open group "${groupId}"`, async () => {
      const groupPage = new GroupPage(page, options);
      await groupPage.gotoHash(groupHash(groupId));
      return groupPage;
    });
  }

  static async openThemed(
    page: Page,
    groupId: string,
    theme: ResolvedTheme,
    options?: OpenPageOptions,
  ): Promise<GroupPage> {
    return test.step(`Open group "${groupId}" (${theme} theme)`, async () => {
      await ReviewAppPage.prepareTheme(page, theme);
      const groupPage = new GroupPage(page, options);
      await groupPage.gotoHash(groupHash(groupId));
      return groupPage;
    });
  }

  /** Navigates in-place via `location.hash` to exercise SPA hashchange without a full reload. */
  async switchGroupByHash(groupId: string): Promise<void> {
    await test.step(`Switch to group "${groupId}" via location.hash`, async () => {
      await this.page.evaluate((hash) => {
        location.hash = hash;
      }, groupHash(groupId));
    });
  }

  /** Returns the Pierre code diff container that renders the given gutter line number. */
  codeDiffContainingLine(lineNumber: string): CodeDiffComponent {
    const container = this.page
      .locator("diffs-container")
      .filter({ has: this.page.locator(`[data-column-number="${lineNumber}"]`) });
    return new CodeDiffComponent(this.page, container);
  }

  get firstFocusToggle(): Locator {
    return this.page.getByRole("button", { name: /Show whole hunk|Back to focus/i }).first();
  }

  get firstCommentButton(): Locator {
    return this.page.getByRole("button", { name: /^Comment on / }).first();
  }

  async toggleFirstFocusBar(): Promise<void> {
    await test.step("Toggle focus bar", async () => {
      await this.firstFocusToggle.click();
    });
  }

  async openAndCancelFirstComment(): Promise<void> {
    await test.step("Open and cancel comment composer", async () => {
      await this.firstCommentButton.click();
      await this.composer.cancel();
    });
  }
}
