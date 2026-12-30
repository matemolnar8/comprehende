import { expect as baseExpect, test, type Page } from "@playwright/test";
import { THEME_STORAGE_KEY, type ResolvedTheme } from "../../src/ui/lib/theme.ts";
import { CommentComposerComponent } from "../components/comment-composer.component.ts";
import { CommentsSheetComponent } from "../components/comments-sheet.component.ts";
import { HeaderComponent } from "../components/header.component.ts";
import { InspectorComponent } from "../components/inspector.component.ts";
import { MobileShellComponent } from "../components/mobile-shell.component.ts";
import { SidebarComponent } from "../components/sidebar.component.ts";
import { frames, groupHash, serverUrl, waitForCode } from "../fixtures.ts";

export type OpenPageOptions = {
  baseUrl?: string;
};

/**
 * Base page object for the Comprehende review app shell.
 * Composes persistent chrome (header, sidebar, mobile shell, comments sheet, composer, inspector)
 * and shared navigation/keyboard actions.
 */
export class ReviewAppPage {
  readonly kind: "review" | "overview" | "group" | "changes" = "review";
  readonly page: Page;
  readonly baseUrl: string;
  readonly header: HeaderComponent;
  readonly sidebar: SidebarComponent;
  readonly mobile: MobileShellComponent;
  readonly comments: CommentsSheetComponent;
  readonly composer: CommentComposerComponent;
  readonly inspector: InspectorComponent;

  constructor(page: Page, options?: OpenPageOptions) {
    this.page = page;
    this.baseUrl = options?.baseUrl ?? serverUrl();
    this.header = new HeaderComponent(page);
    this.sidebar = new SidebarComponent(page);
    this.mobile = new MobileShellComponent(page);
    this.comments = new CommentsSheetComponent(page);
    this.composer = new CommentComposerComponent(page);
    this.inspector = new InspectorComponent(page);
  }

  /** Installs a pre-paint observer to verify the project theme paints from the very first commit. */
  static async recordFirstFramePaints(page: Page): Promise<void> {
    await test.step("Install first-frame background paint observer", async () => {
      await page.addInitScript(() => {
        const seen = new Set<string>();
        new MutationObserver(() => {
          if (document.querySelector("[aria-busy]") !== null) {
            seen.add(getComputedStyle(document.body).backgroundColor);
            document.documentElement.dataset.paints = [...seen].join("|");
          }
        }).observe(document, { childList: true, subtree: true });
      });
    });
  }

  /** Stubs `window.open` so tests can verify how many tabs a citation opens without leaving the page. */
  static async stubWindowOpen(page: Page): Promise<void> {
    await test.step("Stub window.open to record opened URLs", async () => {
      await page.addInitScript(() => {
        window.open = (url) => {
          const root = document.documentElement;
          root.dataset.opened = `${root.dataset.opened ?? ""} ${String(url)}`.trim();
          return null;
        };
      });
    });
  }

  /** Prepares emulated color scheme and stored theme preference before initial navigation. */
  protected static async prepareTheme(page: Page, theme: ResolvedTheme): Promise<void> {
    await page.emulateMedia({ colorScheme: theme });
    await page.addInitScript(
      ([key, value]) => {
        localStorage.setItem(key, value);
      },
      [THEME_STORAGE_KEY, theme] as const,
    );
  }

  async waitUntilReady(): Promise<void> {
    await this.page.locator('main[aria-busy="false"]').waitFor();
    await baseExpect(this.page.locator('[aria-busy="true"]')).toHaveCount(0);
  }

  async gotoHash(hash: string, options?: { waitUntilReady?: boolean }): Promise<void> {
    await test.step(`Navigate to ${hash}`, async () => {
      await this.page.goto(`${this.baseUrl}/${hash}`);
      if (options?.waitUntilReady !== false) {
        await this.waitUntilReady();
      }
    });
  }

  async gotoOverview(options?: { waitUntilReady?: boolean }): Promise<void> {
    await this.gotoHash("#overview", options);
  }

  async gotoGroup(groupId: string): Promise<void> {
    await this.gotoHash(groupHash(groupId));
  }

  async reload(options?: {
    waitForPaths?: readonly string[];
    waitUntilReady?: boolean;
  }): Promise<void> {
    await test.step("Reload review page", async () => {
      const waitForPaths = options?.waitForPaths;
      if (waitForPaths !== undefined && waitForPaths.length > 0) {
        await Promise.all([
          ...waitForPaths.map((pathname) =>
            this.page.waitForResponse((res) => new URL(res.url()).pathname === pathname),
          ),
          this.page.reload(),
        ]);
      } else {
        await this.page.reload();
      }
      if (options?.waitUntilReady !== false) {
        await this.waitUntilReady();
      }
    });
  }

  async pressKey(key: string): Promise<void> {
    await test.step(`Press key "${key}"`, async () => {
      await this.page.keyboard.press(key);
    });
  }

  /** Simulates holding a key down across repeated keydown events before releasing it. */
  async holdKey(key: string, repeats: number): Promise<void> {
    await test.step(`Hold key "${key}" (${repeats} repeats)`, async () => {
      for (let i = 0; i < repeats; i += 1) {
        await this.page.keyboard.down(key);
      }
      await this.page.keyboard.up(key);
    });
  }

  async waitForCode(): Promise<void> {
    await test.step("Wait for syntax highlighting", async () => {
      await waitForCode(this.page);
    });
  }

  async waitFrames(count: number): Promise<void> {
    await frames(this.page, count);
  }

  async currentHash(): Promise<string> {
    return this.page.evaluate(() => window.location.hash);
  }

  async firstFramePaints(): Promise<string | undefined> {
    return this.page.evaluate(() => document.documentElement.dataset.paints);
  }

  async openedUrls(): Promise<string | undefined> {
    return this.page.evaluate(() => document.documentElement.dataset.opened);
  }

  /** Collects visible text from both light DOM and shadow roots (e.g. Pierre diffs). */
  async allText(): Promise<string> {
    return this.page.evaluate(() => {
      const out: string[] = [];
      const walk = (root: Document | ShadowRoot) => {
        for (const node of root.querySelectorAll("*")) {
          if (node.shadowRoot) {
            out.push(node.shadowRoot.textContent ?? "");
            walk(node.shadowRoot);
          }
        }
      };
      walk(document);
      return `${document.body.innerText}\n${out.join("\n")}`;
    });
  }
}
