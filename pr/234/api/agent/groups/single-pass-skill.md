Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c1ea167b9356f462a0b10c92ebadf3cc040d660f` and `git rev-parse --verify f969c9f4573995113b7b1dab3ebadba6531aa7ad` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames c1ea167b9356f462a0b10c92ebadf3cc040d660f f969c9f4573995113b7b1dab3ebadba6531aa7ad -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  c1ea167b9356f462a0b10c92ebadf3cc040d660f

head               f969c9f4573995113b7b1dab3ebadba6531aa7ad

Named refs at pin: origin/perf/parallel-batch-early-grep ... HEAD

Read the diff:

git diff --find-renames c1ea167b9356f462a0b10c92ebadf3cc040d660f f969c9f4573995113b7b1dab3ebadba6531aa7ad

Review concern 01 of 02: Single-pass workflow and Fields hooks (`single-pass-skill`)

The what:

Updates the workflow steps in `skills-next/comprehende/SKILL.md` to read sources and batches faster and write `review.json` directly in one pass, moving removed Step 5 fact-checking rules into `## Fields`. Step 2 runs MCP and local reads in parallel with the shell block, Step 3 widens batch waves from 6 to 10 with a pre-grouping `git grep` handoff, and `## Fields` gains hooks for failing CI jobs, one-file facts, `"stays"` claims, startup timing shifts, selective `focus`, outside-diff `note` overflow, version deltas, pattern-breaking files, and moved-helper callers.

Attention (tradeoff):
Dropping the visible Step 4 story check and Step 5 pre-write fact list removes the agent's staging scratchpad before writing `review.json`, trading explicit checklists for lower latency and token use. Review completeness now relies on agents applying the relocated rules directly under `## Fields`. Accept this tradeoff if the eval results in [PR #234](source:s1) justify single-pass synthesis.

Hunk refs for this concern:
- skills-next/comprehende/SKILL.md