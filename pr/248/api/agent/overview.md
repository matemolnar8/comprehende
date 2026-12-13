Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 958fbdffb94002af964c18a0688925d160100180` and `git rev-parse --verify 0cd25ec226fadcb1de4765386eb0a36f592fcac6` in this repository.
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

base (merge-base)  958fbdffb94002af964c18a0688925d160100180

head               0cd25ec226fadcb1de4765386eb0a36f592fcac6

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 958fbdffb94002af964c18a0688925d160100180 0cd25ec226fadcb1de4765386eb0a36f592fcac6

Commits:
- 0cd25ec2 test(e2e): wait for Shiki highlight and fonts before measuring line numbers

The title:

De-flake line-number alignment Playwright test

The why:

The line-number alignment test in e2e/ui.spec.ts intermittently failed on main CI with right: 0 or detached elements while Pierre replaced gutter nodes after Shiki finished highlighting.

The what (small):

Shares waitForCode in e2e/helpers.ts and waits for Shiki highlighting and fonts before measuring line numbers atomically.

## Review concerns

### 01 Wait for Shiki and fonts before measuring (`deflake-line-numbers`)

Moves waitForCode into e2e/helpers.ts so e2e/ui.spec.ts waits for Pierre's async Shiki render and document fonts before reading line-number cells in one evaluate call.

[groups/deflake-line-numbers.md](groups/deflake-line-numbers.md)