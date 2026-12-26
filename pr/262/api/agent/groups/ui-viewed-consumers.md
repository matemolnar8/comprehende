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

Review concern 03 of 04: Wire UI views and counts to hunk keys (`ui-viewed-consumers`)

The what:

Updates file cards, group toggles, navigation lists, sidebar, overview, header, mobile shell, and the UI catalogue to read and toggle per-file hunk keys.

Depends on:
- 02 Hunk-keyed viewed store, progress math, and shortcut (`viewed-state-store`)

Hunk refs for this concern:
- src/ui/components/HunkView.tsx
- src/ui/components/ViewedToggle.tsx
- src/ui/components/ReadingMark.tsx
- src/ui/components/GroupBrief.tsx
- src/ui/components/Overview.tsx
- src/ui/components/Sidebar.tsx
- src/ui/components/FileNav.tsx
- src/ui/components/Header.tsx
- src/ui/components/MobileShell.tsx
- src/ui/catalogue/CatalogueApp.tsx