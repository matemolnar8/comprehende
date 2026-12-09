Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c1ea167b9356f462a0b10c92ebadf3cc040d660f` and `git rev-parse --verify f969c9f4573995113b7b1dab3ebadba6531aa7ad` in this repository.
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

base (merge-base)  c1ea167b9356f462a0b10c92ebadf3cc040d660f

head               f969c9f4573995113b7b1dab3ebadba6531aa7ad

Named refs at pin: origin/perf/parallel-batch-early-grep ... HEAD

Read the diff:

git diff --find-renames c1ea167b9356f462a0b10c92ebadf3cc040d660f f969c9f4573995113b7b1dab3ebadba6531aa7ad

Commits:
- f969c9f4 Restore grep/CI/one-file fact homes in Fields and tighten Step 2-5 wording
- d57b1d59 Deduplicate Step 5 against Fields, widen batch waves to 10, and add zero-deliberation grep handoff
- 9fdf832b Align notes overflow and helper caller homes between Step 5 and Fields
- 412b5963 Address R1 review findings on single-pass synthesis
- bac866be perf(skill): synthesize review.json in a single pass without intermediate reply

Sources:
- pr PR #234 Cuts review time 53.5% vs main, stacked on #232.
  https://github.com/matemolnar8/comprehende/pull/234
- pr PR #232 Lower stack layer: 6-wide batch reads and Step 3 grep.
  https://github.com/matemolnar8/comprehende/pull/232

The title:

perf(skill): single-pass review synthesis, 10-wide batch waves, and zero-deliberation grep

The why:

[PR #234](source:s1) cuts review generation time and token use without losing quality by dropping intermediate Step 4 and 5 essays. It builds on the parallel reads and Step 3 grep in [PR #232](source:s2).

The what (small):

Switches the comprehende skill to single-pass synthesis, 10-wide batch reads, and self-contained Fields hooks.

## Review concerns

### 01 Single-pass workflow and Fields hooks (`single-pass-skill`)

Updates the workflow steps in `skills-next/comprehende/SKILL.md` to read sources and batches faster and write `review.json` directly in one pass, moving removed Step 5 fact-checking rules into `## Fields`. Step 2 runs MCP and local reads in parallel with the shell block, Step 3 widens batch waves from 6 to 10 with a pre-grouping `git grep` handoff, and `## Fields` gains hooks for failing CI jobs, one-file facts, `"stays"` claims, startup timing shifts, selective `focus`, outside-diff `note` overflow, version deltas, pattern-breaking files, and moved-helper callers.

Attention (tradeoff):
Dropping the visible Step 4 story check and Step 5 pre-write fact list removes the agent's staging scratchpad before writing `review.json`, trading explicit checklists for lower latency and token use. Review completeness now relies on agents applying the relocated rules directly under `## Fields`. Accept this tradeoff if the eval results in [PR #234](source:s1) justify single-pass synthesis.

[groups/single-pass-skill.md](groups/single-pass-skill.md)

### 02 Synced agent skill copy (`synced-skill-copy`)

Copies the exact `skills-next/comprehende/SKILL.md` hunks into `.agents/skills/comprehende/SKILL.md` via `pnpm sync:skill`, so this file is safe to skip after reviewing the source.

[groups/synced-skill-copy.md](groups/synced-skill-copy.md)