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

Review concern 04 of 04: Heap-based moved-line matcher (`moved-lines`)

Part: moved-lines

The what:

Replaces the sorted all-starts matcher in `markMovedLines` with left-maximal run-length matching, a binary max-heap, and path-compressed slot jumps.

Attention (contract):
When a higher-scoring match claims part of an overlapping candidate, `markMovedLines` now re-enqueues every uncovered prefix, middle, or suffix sub-segment with score at least `MOVED_MIN_ALNUM`, breaking score and length ties by left-maximal discovery `order`. Given `delX = [p1, p2, s1, s2]`, `delY = [s1, s2, s3, s4]`, and `add = [p1, p2, s1, s2, s3, s4]`, `delY` claims `[s1..s4]`; the old matcher dropped `delX` whole, whereas the new matcher marks `[p1, p2]` as moved from `delX`.

Hunk refs for this concern:
- src/git/moved.ts
- src/git/moved.test.ts