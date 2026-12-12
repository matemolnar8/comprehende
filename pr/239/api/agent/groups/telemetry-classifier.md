Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c3ec8612d0896862f04f0543ec82a3217a70d58b` and `git rev-parse --verify 77c2d89610177df6b913eaed730486eb7bbdff30` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames c3ec8612d0896862f04f0543ec82a3217a70d58b 77c2d89610177df6b913eaed730486eb7bbdff30 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  c3ec8612d0896862f04f0543ec82a3217a70d58b

head               77c2d89610177df6b913eaed730486eb7bbdff30

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames c3ec8612d0896862f04f0543ec82a3217a70d58b 77c2d89610177df6b913eaed730486eb7bbdff30

Review concern 01 of 03: Shell command classifier and clipping helpers (`telemetry-classifier`)

The what:

Splits unclipped detail lookup from 200-char clipping in `headless.ts` and adds `telemetry.ts` to strip POSIX heredocs, classify shell commands, and cap validate errors.

Hunk refs for this concern:
- scripts/eval/headless.ts
- scripts/eval/headless.test.ts
- scripts/eval/telemetry.ts
- scripts/eval/telemetry.test.ts