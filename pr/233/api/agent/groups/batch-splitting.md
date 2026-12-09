Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify af655dd62e0f7ff5ded78c99df323c10092e2633` and `git rev-parse --verify a2bd62ccd9f067f91c4b01906d785622098a8cd3` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames af655dd62e0f7ff5ded78c99df323c10092e2633 a2bd62ccd9f067f91c4b01906d785622098a8cd3 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  af655dd62e0f7ff5ded78c99df323c10092e2633

head               a2bd62ccd9f067f91c4b01906d785622098a8cd3

Named refs at pin: origin/perf/fast-diff-pregroup ... HEAD

Read the diff:

git diff --find-renames af655dd62e0f7ff5ded78c99df323c10092e2633 a2bd62ccd9f067f91c4b01906d785622098a8cd3

Review concern 02 of 03: 27k budget and hunk splitting (`batch-splitting`)

Part: compact-batches

The what:

Raises BATCH_CHARS to 27_000, reserves chrome and preamble overhead, and splits oversized hunks at line boundaries in src/review/batch.ts, building on packBatches from [PR #231](source:s2). Shared import and test hunks also carry pregroup-digest code.

Attention (tradeoff):
sliceHunkLines splits oversized hunks at line boundaries without mid-line truncation, so a single line longer than freshCap still prints whole and can exceed budget. When a batch already holds pieces, packOversizedHunk appends a leading slice if doing so saves one batch overall. Confirm both tradeoffs are acceptable versus truncating long lines or opening an extra batch.

Depends on:
- 01 Single-column patch numbering (`compact-numbering`)

Hunk refs for this concern:
- src/review/batch.ts@1+1
- src/review/batch.ts@72+82
- src/review/batch.ts@102+113
- src/review/batch.ts@132+239
- src/review/batch.ts@144+255
- src/review/batch.ts@165+276
- src/review/batch.test.ts@1+1
- src/review/batch.test.ts@66+72
- src/review/batch.test.ts@87+93
- src/review/batch.test.ts@102+108