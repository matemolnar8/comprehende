Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 1b94aabd2089dbb006b1c2e88631b77bd0a51bba` and `git rev-parse --verify 102ae6d535b0b8aaca64e24ccff2014320b20aac` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 1b94aabd2089dbb006b1c2e88631b77bd0a51bba 102ae6d535b0b8aaca64e24ccff2014320b20aac -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  1b94aabd2089dbb006b1c2e88631b77bd0a51bba

head               102ae6d535b0b8aaca64e24ccff2014320b20aac

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 1b94aabd2089dbb006b1c2e88631b77bd0a51bba 102ae6d535b0b8aaca64e24ccff2014320b20aac

Review concern 03 of 05: Golden screenshot regression tests (`golden-screenshots`)

Part: Browser suite

The what:

Adds 8 Linux Chromium golden screenshot tests in `screenshots.spec.ts` (`maxDiffPixels: 100`, waiting for Shiki worker tokens and decoded images) covering every major UI feature.

Attention (tradeoff):
Golden baselines are Linux Chromium only (`screenshots.spec.ts` skips on macOS/Windows) so OS font rendering and macOS `⌘↵` keycap hints do not fail local runs or overwrite Linux CI baselines. Contributors on macOS rely on CI or a Linux machine to update baselines.

Depends on:
- 02 Playwright test suite and CI job (`suite`)

Hunk refs for this concern:
- scripts/ui-browser/screenshots.spec.ts
- scripts/ui-browser/__screenshots__/overview-light.png
- scripts/ui-browser/__screenshots__/group-diff-dark.png
- scripts/ui-browser/__screenshots__/markdown-guide-light.png
- scripts/ui-browser/__screenshots__/images-slider-light.png
- scripts/ui-browser/__screenshots__/inspector-blame-dark.png
- scripts/ui-browser/__screenshots__/comments-light.png
- scripts/ui-browser/__screenshots__/mobile-group-dark.png
- scripts/ui-browser/__screenshots__/mobile-groups-sheet-dark.png