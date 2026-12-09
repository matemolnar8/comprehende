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

Review concern 03 of 03: Opt-in pregroup --digest flag (`pregroup-digest`)

Part: pregroup-digest

The what:

Wires pregroup --digest through args, cmdPregroup, and main to print the digest from the single readDiff pass and inline batch 1 when it fits. Shared batch.ts and batch.test.ts hunks also touch batch splitting.

Attention (contract):
Passing --digest to pregroup changes stdout from the draft path to the digest (plus inline batch 1 with 'read: inline' when one batch fits) and moves the draft path to stderr. On a small diff, plain pregroup still prints only the draft path on stdout while pregroup --digest prints '# Digest ...' and '# Batch 1 of 1 ...'. Confirm this split matches the planned skill update.

Hunk refs for this concern:
- src/review/batch.ts@1+1
- src/review/batch.ts@238+370
- src/review/batch.test.ts@1+1
- src/review/batch.test.ts@102+108
- src/cli/args.ts
- src/cli/args.test.ts
- src/cli/commands.ts
- src/cli/commands.test.ts
- src/cli/main.ts