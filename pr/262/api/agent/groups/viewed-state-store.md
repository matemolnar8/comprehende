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

Review concern 02 of 04: Hunk-keyed viewed store, progress math, and shortcut (`viewed-state-store`)

The what:

Replaces path-based viewed state with canonical hunk keys (`useViewedHunks`, `ReadingFile`, `reviewReadingFiles`), falling back to `[path]` for hunk-less lockfiles, and updates `ReviewCtx` and the `v` shortcut.

Attention (contract):
A file counts as viewed in a group once all of its hunks in that group are marked, and counts as viewed overall only when every hunk across all groups and `unassigned` is marked. Pre-existing bare-path entries in `sessionStorage` are ignored for hunk-bearing files while remaining valid for lockfiles.

Depends on:
- 01 Emit per-group hunk keys in review payload (`api-file-hunks`)

Hunk refs for this concern:
- src/ui/lib/viewed-files.ts
- src/ui/lib/viewed-files.test.ts
- src/ui/lib/reading-progress.test.ts
- src/ui/lib/review-ctx.tsx
- src/ui/App.tsx