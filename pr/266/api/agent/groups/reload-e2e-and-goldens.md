Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c9a1002da4fef687b3a129cdbaa22e3374b09175` and `git rev-parse --verify a49e041e601cca79e5413617bd4c2c8f9821a5c4` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames c9a1002da4fef687b3a129cdbaa22e3374b09175 a49e041e601cca79e5413617bd4c2c8f9821a5c4 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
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

Review concern 03 of 03: Update reload E2E tests and desktop goldens (`reload-e2e-and-goldens`)

The what:

Updates Playwright tests to assert Refresh is gone while browser reload still revalidates static exports, and refreshes the 6 desktop golden screenshots where the header changed. Safe to skim the PNGs once the header removal looks right.

Depends on:
- 01 Remove Refresh controls and app reload loop (`remove-refresh-controls`)
- 02 Drop refreshId and stale-image invalidation (`simplify-view-loading`)

Hunk refs for this concern:
- e2e/ui.spec.ts
- e2e/__screenshots__/comments-light.png
- e2e/__screenshots__/group-diff-dark.png
- e2e/__screenshots__/images-slider-light.png
- e2e/__screenshots__/inspector-blame-dark.png
- e2e/__screenshots__/markdown-guide-light.png
- e2e/__screenshots__/overview-light.png