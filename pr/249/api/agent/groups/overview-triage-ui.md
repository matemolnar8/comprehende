Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify bd9b7f34e7236e9b120c066f8204fd08263c55c4` and `git rev-parse --verify cba7a984788219567635fd893f74e249bd4b80ca` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames bd9b7f34e7236e9b120c066f8204fd08263c55c4 cba7a984788219567635fd893f74e249bd4b80ca -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  bd9b7f34e7236e9b120c066f8204fd08263c55c4

head               cba7a984788219567635fd893f74e249bd4b80ca

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames bd9b7f34e7236e9b120c066f8204fd08263c55c4 cba7a984788219567635fd893f74e249bd4b80ca

Review concern 02 of 05: Overview stats, attention preview, and group viewed (`overview-triage-ui`)

Part: Overview triage

The what:

Overview shows bucket totals, per-group counts, an inline `AttentionToggle`, and a `GroupViewedToggle` synced with `useViewedFiles`.

Attention (product):
Overview group rows use a stretched title `HashLink` (`after:absolute after:inset-0`) with `isolate` so clicking plain summary text still opens the group while inline toggles, citations, and links sit at `z-10`. Group headers also show `Mark group viewed` on single-file groups.

Hunk refs for this concern:
- src/ui/lib/viewed-files.ts
- src/ui/lib/viewed-files.test.ts
- src/ui/lib/use-viewed-files.ts
- src/ui/components/Kicker.tsx
- src/ui/components/Attention.tsx
- src/ui/components/ViewedToggle.tsx
- src/ui/components/GroupBrief.tsx
- src/ui/components/Group.tsx
- src/ui/components/ReviewStage.tsx
- src/ui/components/Overview.tsx
- src/ui/App.tsx
- e2e/ui.spec.ts