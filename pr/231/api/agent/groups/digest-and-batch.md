Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 14b7f7f3d05b5a37352c9870be445289aa9f58a9` and `git rev-parse --verify af655dd62e0f7ff5ded78c99df323c10092e2633` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 14b7f7f3d05b5a37352c9870be445289aa9f58a9 af655dd62e0f7ff5ded78c99df323c10092e2633 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  14b7f7f3d05b5a37352c9870be445289aa9f58a9

head               af655dd62e0f7ff5ded78c99df323c10092e2633

Named refs at pin: main ... perf/fast-diff-pregroup

Read the diff:

git diff --find-renames 14b7f7f3d05b5a37352c9870be445289aa9f58a9 af655dd62e0f7ff5ded78c99df323c10092e2633

Review concern 02 of 04: Linear batch packing and mirror bucketing (`digest-and-batch`)

Part: diff-passes

The what:

Splits digest sizing from patch batching, pre-formats hunks for O(K) file splitting, and buckets mirrors by changed-line shape before sorting.

Attention (tradeoff):
Split pieces in `packBatches` now pad line numbers to the file-wide `lineNumberWidth(file.hunks)` instead of recomputing width per slice. When a file has hunks at lines 10 and 1000 and splits across batches, the first piece uses a 4-column gutter instead of 2; [PR #231](source:s1) accepts the extra padding to pre-format each hunk once in O(K) time.

Hunk refs for this concern:
- src/review/show.ts
- src/review/batch.ts
- src/review/digest.ts