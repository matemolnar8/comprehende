Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify af655dd62e0f7ff5ded78c99df323c10092e2633` and `git rev-parse --verify a2bd62ccd9f067f91c4b01906d785622098a8cd3` in this repository.
   Done when both objects exist.

2. Choose the relevant review concerns.
   Read Review concerns. Fetch a concern file only when that concern is relevant to the question.
   Done when every concern the question touches has its markdown loaded.

3. Answer from live git.
   Follow those files. Use the why and the what as interpretation. Live git wins when they disagree.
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

Commits:
- a2bd62cc Compact patch numbering, split oversized hunks, and add pregroup --digest

Sources:
- pr PR #233 Cuts batch counts and Step 2 CLI round trips.
  https://github.com/matemolnar8/comprehende/pull/233
- pr PR #231 Lower stack layer adding digestAndSize and O(K) packBatches.
  https://github.com/matemolnar8/comprehende/pull/231

The title:

perf(review): compact patch numbering, split oversized hunks, and add pregroup --digest

The why:

[PR #233](source:s1) cuts batch counts and Step 2 CLI round trips.

The what (medium):

Drops blank line-number columns on added and deleted files and splits oversized hunks under a 27k batch cap. Also adds opt-in pregroup --digest to inline batch 1.

Things to check:
- [PR #233](source:s1) states BATCH_CHARS rose from 24_000 to 27_000, but src/review/batch.ts changes it from 25_000 to 27_000 (also shifting --help in src/cli/args.ts from 25,000 to 27,000); no source explains the 24_000 figure.

## Review concerns

### 01 Single-column patch numbering (`compact-numbering`)

Adds numberingMode and numberedHunkLines in src/review/show.ts so pure-added and pure-deleted patches drop their empty partner line-number column. Every show --batch, --file, and --hunk path picks up this layout.

Attention (contract):
Every show --batch, --file, and --hunk output changes format for added and deleted files. On a 10-line added file, numberedPatch previously printed '    1 +line 1' with a blank old-line column and now prints ' 1 +line 1', while modified and renamed files keep both columns. Confirm readers and downstream tools accept single-column prefixes on added and deleted files.

[groups/compact-numbering.md](groups/compact-numbering.md)

### 02 27k budget and hunk splitting (`batch-splitting`)

Raises BATCH_CHARS to 27_000, reserves chrome and preamble overhead, and splits oversized hunks at line boundaries in src/review/batch.ts, building on packBatches from [PR #231](source:s2). Shared import and test hunks also carry pregroup-digest code.

Attention (tradeoff):
sliceHunkLines splits oversized hunks at line boundaries without mid-line truncation, so a single line longer than freshCap still prints whole and can exceed budget. When a batch already holds pieces, packOversizedHunk appends a leading slice if doing so saves one batch overall. Confirm both tradeoffs are acceptable versus truncating long lines or opening an extra batch.

Depends on:
- 01 Single-column patch numbering (`compact-numbering`)

[groups/batch-splitting.md](groups/batch-splitting.md)

### 03 Opt-in pregroup --digest flag (`pregroup-digest`)

Wires pregroup --digest through args, cmdPregroup, and main to print the digest from the single readDiff pass and inline batch 1 when it fits. Shared batch.ts and batch.test.ts hunks also touch batch splitting.

Attention (contract):
Passing --digest to pregroup changes stdout from the draft path to the digest (plus inline batch 1 with 'read: inline' when one batch fits) and moves the draft path to stderr. On a small diff, plain pregroup still prints only the draft path on stdout while pregroup --digest prints '# Digest ...' and '# Batch 1 of 1 ...'. Confirm this split matches the planned skill update.

[groups/pregroup-digest.md](groups/pregroup-digest.md)