Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 818e31a91156cc43fc01b73dd487a58c2ef4c2eb` and `git rev-parse --verify 48bcaba2743acaf109596e4b3cbffdc5108cc2a4` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb 48bcaba2743acaf109596e4b3cbffdc5108cc2a4 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  818e31a91156cc43fc01b73dd487a58c2ef4c2eb

head               48bcaba2743acaf109596e4b3cbffdc5108cc2a4

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb 48bcaba2743acaf109596e4b3cbffdc5108cc2a4

Review concern 01 of 05: Lost trials exit 2 (`lost-trials`)

Part: Quota stop

The what:

`trialLost` in `result.ts` marks a trial with a producer error or an unfinished grader, and `runExitCode` exits 2 for any such trial. The run prints `trials N  ok A  failed B  lost C` after the totals.

Attention (contract):
A run with one lost trial and one failed expect now exits 2, not 1, so exit 1 alone no longer means a skill regression. The CI eval step fails on any nonzero code, so CI still goes red. A local script that tests for exactly 1 misses the new code.

Hunk refs for this concern:
- scripts/eval/result.ts
- scripts/eval/result.test.ts
- AGENTS.md
- docs/eval.md@12+12
- scripts/eval/run.ts@34+36
- scripts/eval/run.ts@154+203