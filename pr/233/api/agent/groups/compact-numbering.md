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

Review concern 01 of 03: Single-column patch numbering (`compact-numbering`)

Part: compact-batches

The what:

Adds numberingMode and numberedHunkLines in src/review/show.ts so pure-added and pure-deleted patches drop their empty partner line-number column. Every show --batch, --file, and --hunk path picks up this layout.

Attention (contract):
Every show --batch, --file, and --hunk output changes format for added and deleted files. On a 10-line added file, numberedPatch previously printed '    1 +line 1' with a blank old-line column and now prints ' 1 +line 1', while modified and renamed files keep both columns. Confirm readers and downstream tools accept single-column prefixes on added and deleted files.

Hunk refs for this concern:
- src/review/show.ts
- src/review/show.test.ts