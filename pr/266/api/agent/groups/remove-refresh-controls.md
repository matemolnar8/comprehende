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

Review concern 01 of 03: Remove Refresh controls and app reload loop (`remove-refresh-controls`)

The what:

Removes the desktop and mobile Refresh controls, the `r` shortcut, and `App`'s multi-load concurrency and context wiring in favor of a single mount fetch.

Hunk refs for this concern:
- src/ui/App.tsx
- src/ui/lib/review-ctx.tsx
- src/ui/components/Header.tsx
- src/ui/components/DisplayMenu.tsx
- src/ui/components/MobileShell.tsx
- src/ui/components/WaitMark.tsx
- src/ui/components/ImageDiff.tsx