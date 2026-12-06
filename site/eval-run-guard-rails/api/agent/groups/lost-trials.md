Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 5c8d19b8fb10155bfae6dac665737e878ccfc0dd` and `git rev-parse --verify c63f900d2b7352d78495be20b5ce8cfeef45d360` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 5c8d19b8fb10155bfae6dac665737e878ccfc0dd c63f900d2b7352d78495be20b5ce8cfeef45d360 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  5c8d19b8fb10155bfae6dac665737e878ccfc0dd

head               c63f900d2b7352d78495be20b5ce8cfeef45d360

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 5c8d19b8fb10155bfae6dac665737e878ccfc0dd c63f900d2b7352d78495be20b5ce8cfeef45d360

Review concern 01 of 05: Lost trials exit 2 (`lost-trials`)

Part: Quota stop

The what:

`trialLost` in `result.ts` marks a trial lost on a quota or login stop, on a producer error that left no checked review, or on a grader run that did not finish. `runExitCode` exits 2 for any lost trial, and the run prints `trials N  ok A  failed B  lost C` after the totals. `runRubricGrader` now turns a grader timeout into an error status, so it counts as lost instead of passing.

Attention (contract):
A run with one lost trial and one failed expect now exits 2, not 1, so exit 1 alone no longer means a skill regression. The CI eval step fails on any nonzero code, so CI still goes red. A local script that tests for exactly 1 misses the new code.

Hunk refs for this concern:
- scripts/eval/result.ts
- scripts/eval/result.test.ts
- AGENTS.md
- docs/eval.md@12+12
- scripts/eval/run.ts@34+36
- scripts/eval/run.ts@154+208
- .cursor/BUGBOT.md
- scripts/eval/graders.test.ts@1+1
- scripts/eval/graders.test.ts@7+7
- scripts/eval/graders.test.ts@17+18
- scripts/eval/graders.test.ts@433+440
- scripts/eval/graders.ts@213+213
- scripts/eval/graders.ts@221+222
- scripts/eval/report.test.ts