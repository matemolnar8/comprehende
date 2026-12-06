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

Review concern 05 of 05: Reduced motion theme flash (`motion`)

Part: Reduced motion

The what:

Under `prefers-reduced-motion`, `transition-duration` is `0s` instead of `0.01ms` on every element. With `transition-property` at its default `all`, the old value let the body paint the built-in colours for one frame before the project theme.

Attention (product):
This is the one change to shipped UI code in a test-tooling branch. Users with reduced motion now get no transitions at all, where before every transition ran for 0.01ms. The suite's first-paint test covers both motion settings.

Hunk refs for this concern:
- src/ui/styles.css