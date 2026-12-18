Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 0d1f754c79b85a2a9b96a1b0b23a5b8cbcb21c0c` and `git rev-parse --verify ce4a1e031f5ccf40ad72182a9ea78e6d058e60be` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 0d1f754c79b85a2a9b96a1b0b23a5b8cbcb21c0c ce4a1e031f5ccf40ad72182a9ea78e6d058e60be -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  0d1f754c79b85a2a9b96a1b0b23a5b8cbcb21c0c

head               ce4a1e031f5ccf40ad72182a9ea78e6d058e60be

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 0d1f754c79b85a2a9b96a1b0b23a5b8cbcb21c0c ce4a1e031f5ccf40ad72182a9ea78e6d058e60be

Review concern 02 of 04: Shared hunk anchoring, snippet commenting, and line labels (`comment-anchoring-and-snippets`)

The what:

Unifies Pierre row annotations across `PierreFileDiff` and Markdown code snippets, anchors long rendered-block comments inside visible hunks in Source view, and adds source-line labels to comment cards and composers.

Attention (contract):
`PierreFileDiff` now anchors any comment whose `[start, end]` overlaps a shown hunk onto the last visible line inside `[start, end]` via `anchorLineInHunks` (and skips non-owning sibling focus cuts via `siblingPatches`). For a 10-line wrapped paragraph edited on line 2 (hunk `1..5`), the stored target stays `lines 1–10` and renders on line 5 in Source view rather than disappearing until context is expanded. Decide whether clamping overlapping ranges to the hunk edge is the right Source-view contract.

Depends on:
- 01 Markdown source-line mapping and pin partitioning (`source-line-mapping`)

Hunk refs for this concern:
- src/ui/lib/review-comments.ts
- src/ui/lib/review-comments.test.ts
- src/ui/PierreDiff.tsx
- src/ui/components/YourComments.tsx
- src/ui/components/HunkView.tsx