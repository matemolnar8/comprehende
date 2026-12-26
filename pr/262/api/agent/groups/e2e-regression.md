Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 832e715256e3bb217ec90ecbdb168957dd6a6437` and `git rev-parse --verify 354134d5e5674a2311a7bd630297d3637ac3c1a3` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 832e715256e3bb217ec90ecbdb168957dd6a6437 354134d5e5674a2311a7bd630297d3637ac3c1a3 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  832e715256e3bb217ec90ecbdb168957dd6a6437

head               354134d5e5674a2311a7bd630297d3637ac3c1a3

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 832e715256e3bb217ec90ecbdb168957dd6a6437 354134d5e5674a2311a7bd630297d3637ac3c1a3

Review concern 04 of 04: Split-file viewed state browser regression test (`e2e-regression`)

The what:

Adds a Playwright test serving a fixture with `src/app.ts` split across two groups to verify per-group isolation, reload persistence, group toggle, and the `v` shortcut.

Depends on:
- 03 Wire UI views and counts to hunk keys (`ui-viewed-consumers`)

Hunk refs for this concern:
- e2e/ui.spec.ts