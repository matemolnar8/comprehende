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

Review concern 02 of 03: Drop refreshId and stale-image invalidation (`simplify-view-loading`)

The what:

Removes in-place revalidation plumbing from diff, inspector, markdown, and image loaders while keeping `cache: "no-cache"` so browser reload revalidates static exports.

Depends on:
- 01 Remove Refresh controls and app reload loop (`remove-refresh-controls`)

Hunk refs for this concern:
- src/ui/components/HunkView.tsx
- src/ui/PierreDiff.tsx
- src/ui/components/Inspector.tsx
- src/ui/components/MarkdownDiff.tsx
- src/ui/lib/image-loader.ts
- src/ui/lib/pixel-diff.worker.ts