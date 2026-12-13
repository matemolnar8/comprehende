Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 958fbdffb94002af964c18a0688925d160100180` and `git rev-parse --verify 0cd25ec226fadcb1de4765386eb0a36f592fcac6` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 958fbdffb94002af964c18a0688925d160100180 0cd25ec226fadcb1de4765386eb0a36f592fcac6 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  958fbdffb94002af964c18a0688925d160100180

head               0cd25ec226fadcb1de4765386eb0a36f592fcac6

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 958fbdffb94002af964c18a0688925d160100180 0cd25ec226fadcb1de4765386eb0a36f592fcac6

Review concern 01 of 01: Wait for Shiki and fonts before measuring (`deflake-line-numbers`)

The what:

Moves waitForCode into e2e/helpers.ts so e2e/ui.spec.ts waits for Pierre's async Shiki render and document fonts before reading line-number cells in one evaluate call.

Hunk refs for this concern:
- e2e/helpers.ts
- e2e/screenshots.spec.ts
- e2e/ui.spec.ts