Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 1b94aabd2089dbb006b1c2e88631b77bd0a51bba` and `git rev-parse --verify 902d0fa437e44aa2f5aff5dc5c76e036ce4d8060` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 1b94aabd2089dbb006b1c2e88631b77bd0a51bba 902d0fa437e44aa2f5aff5dc5c76e036ce4d8060 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  1b94aabd2089dbb006b1c2e88631b77bd0a51bba

head               902d0fa437e44aa2f5aff5dc5c76e036ce4d8060

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 1b94aabd2089dbb006b1c2e88631b77bd0a51bba 902d0fa437e44aa2f5aff5dc5c76e036ce4d8060

Review concern 03 of 05: Golden screenshot regression tests (`golden-screenshots`)

Part: Browser suite

The what:

Adds 8 Linux Chromium golden screenshot tests in `e2e/screenshots.spec.ts` (`maxDiffPixels: 100`, waiting for Shiki worker tokens and decoded images) covering every major UI feature.

Attention (tradeoff):
Golden baselines are Linux Chromium only (`e2e/screenshots.spec.ts` skips on macOS/Windows) so OS font rendering and macOS `⌘↵` keycap hints do not fail local runs or overwrite Linux CI baselines. Contributors on macOS rely on CI or a Linux machine to update baselines.

Depends on:
- 02 Playwright test suite and CI job (`suite`)

Hunk refs for this concern:
- e2e/screenshots.spec.ts
- e2e/__screenshots__/overview-light.png
- e2e/__screenshots__/group-diff-dark.png
- e2e/__screenshots__/markdown-guide-light.png
- e2e/__screenshots__/images-slider-light.png
- e2e/__screenshots__/inspector-blame-dark.png
- e2e/__screenshots__/comments-light.png
- e2e/__screenshots__/mobile-group-dark.png
- e2e/__screenshots__/mobile-groups-sheet-dark.png