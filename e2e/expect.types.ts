/**
 * Compile-time type checks for `e2e/expect.ts` (included in `e2e/tsconfig.json`, excluded from Playwright's `*.spec.ts` glob).
 * Ensures `.not` stripping and receiver-type narrowing never regress silently.
 */

import type { Page } from "@playwright/test";
import type { CommentComposerComponent } from "./components/comment-composer.component.ts";
import type {
  FileCardComponent,
  ImageFileCardComponent,
} from "./components/file-card.component.ts";
import { expect } from "./expect.ts";
import type { GroupPage } from "./pages/group.page.ts";
import type { OverviewGroupRowComponent, OverviewPage } from "./pages/overview.page.ts";

export function verifyExpectTypes(
  page: Page,
  overview: OverviewPage,
  group: GroupPage,
  row: OverviewGroupRowComponent,
  fileCard: FileCardComponent,
  imageCard: ImageFileCardComponent,
  composer: CommentComposerComponent,
): void {
  // Positive-only matchers must be rejected under every `.not` path.
  // @ts-expect-error positive-only matcher forbidden on .not
  void expect(overview).not.toHaveGoldenScreenshot("x.png");
  // @ts-expect-error positive-only matcher forbidden on .soft().not
  void expect.soft(group).not.toHaveNoHorizontalOverflow();
  // @ts-expect-error positive-only matcher forbidden after .configure()
  void expect.configure({ timeout: 1000 })(composer).not.toBeOpenFor("Line 1");
  // @ts-expect-error positive-only matcher forbidden on .resolves.not
  void expect(Promise.resolve(overview)).resolves.not.toHoldLayoutInvariants();
  // @ts-expect-error positive-only matcher forbidden on .rejects.not
  void expect(Promise.resolve(overview)).rejects.not.toHoldLayoutInvariants();
  // @ts-expect-error positive-only matcher forbidden on .poll().not
  void expect.poll(() => overview).not.toHaveNoHorizontalOverflow();
  // @ts-expect-error coupled file-card state matcher is positive-only
  void expect(fileCard).not.toBeViewedAndCollapsed();
  // @ts-expect-error extend is omitted so callers cannot bypass .not stripping
  void expect.extend({});

  // Receiver narrowing must reject incompatible receivers.
  // @ts-expect-error raw Page must not receive ReviewAppPage matchers
  void expect(page).toHaveGoldenScreenshot("x.png");
  // @ts-expect-error plain FileCard must not receive ImageFileCard matchers
  void expect(fileCard).toHavePixels([]);
  // @ts-expect-error OverviewPage must not receive GroupPage matchers
  void expect(overview).toFocusAttention("app");

  // Positive calls, subtype covariance, reversible `.not`, and built-in matchers must compile.
  void expect(overview).toHaveGoldenScreenshot("x.png");
  void expect(group).toHaveGoldenScreenshot("x.png");
  void expect(imageCard).toBeViewedAndCollapsed();
  void expect(imageCard).toBeUnviewedAndExpanded();
  void expect(fileCard).toBeViewedAndCollapsed();
  void expect(row).toShowExpandedAttention("A contract to check", "note");
  void expect(row).not.toShowExpandedAttention("A contract to check", "note");
  void expect(overview.page).not.toHaveURL(/x/);
}
