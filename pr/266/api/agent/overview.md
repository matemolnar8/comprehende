Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c9a1002da4fef687b3a129cdbaa22e3374b09175` and `git rev-parse --verify a49e041e601cca79e5413617bd4c2c8f9821a5c4` in this repository.
   Done when both objects exist.

2. Choose the relevant review concerns.
   Read Review concerns. Fetch a concern file only when that concern is relevant to the question.
   Done when every concern the question touches has its markdown loaded.

3. Answer from live git.
   Follow those files. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  c9a1002da4fef687b3a129cdbaa22e3374b09175

head               a49e041e601cca79e5413617bd4c2c8f9821a5c4

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames c9a1002da4fef687b3a129cdbaa22e3374b09175 a49e041e601cca79e5413617bd4c2c8f9821a5c4

Commits:
- a49e041e refactor(ui): remove in-app refresh button and shortcut

Sources:
- pr PR #266
  https://github.com/matemolnar8/comprehende/pull/266

The title:

Remove unused in-app Refresh button and shortcut

The why:

The in-app Refresh button and `r` shortcut were unused, while normal browser reload already fetches updated reviews ([PR #266](source:pr266)).

The what (small):

Removes the in-app Refresh controls, `r` shortcut, and reload-in-place plumbing while keeping `cache: "no-cache"` revalidation for normal browser reloads.

## Review concerns

### 01 Remove Refresh controls and app reload loop (`remove-refresh-controls`)

Removes the desktop and mobile Refresh controls, the `r` shortcut, and `App`'s multi-load concurrency and context wiring in favor of a single mount fetch.

[groups/remove-refresh-controls.md](groups/remove-refresh-controls.md)

### 02 Drop refreshId and stale-image invalidation (`simplify-view-loading`)

Removes in-place revalidation plumbing from diff, inspector, markdown, and image loaders while keeping `cache: "no-cache"` so browser reload revalidates static exports.

Depends on:
- 01 Remove Refresh controls and app reload loop (`remove-refresh-controls`)

[groups/simplify-view-loading.md](groups/simplify-view-loading.md)

### 03 Update reload E2E tests and desktop goldens (`reload-e2e-and-goldens`)

Updates Playwright tests to assert Refresh is gone while browser reload still revalidates static exports, and refreshes the 6 desktop golden screenshots where the header changed. Safe to skim the PNGs once the header removal looks right.

Depends on:
- 01 Remove Refresh controls and app reload loop (`remove-refresh-controls`)
- 02 Drop refreshId and stale-image invalidation (`simplify-view-loading`)

[groups/reload-e2e-and-goldens.md](groups/reload-e2e-and-goldens.md)