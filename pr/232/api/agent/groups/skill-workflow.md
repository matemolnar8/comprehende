Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 14b7f7f3d05b5a37352c9870be445289aa9f58a9` and `git rev-parse --verify c1ea167b9356f462a0b10c92ebadf3cc040d660f` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 14b7f7f3d05b5a37352c9870be445289aa9f58a9 c1ea167b9356f462a0b10c92ebadf3cc040d660f -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  14b7f7f3d05b5a37352c9870be445289aa9f58a9

head               c1ea167b9356f462a0b10c92ebadf3cc040d660f

Named refs at pin: origin/main ... origin/perf/parallel-batch-early-grep

Read the diff:

git diff --find-renames 14b7f7f3d05b5a37352c9870be445289aa9f58a9 c1ea167b9356f462a0b10c92ebadf3cc040d660f

Review concern 01 of 01: Parallel batch reads and earlier grep (`skill-workflow`)

The what:

Rewrites workflow steps 3 through 6 to batch up to 6 `show --batch` calls in parallel, move outside-diff `git grep` before grouping, combine steps 4 and 5 into one turn, and edit `review.json` in place on `validate` failure. Skip `.agents/skills/comprehende/SKILL.md`; it is an identical synced copy of `skills-next/comprehende/SKILL.md`.

Attention (tradeoff):
Moving the outside-diff `git grep` from Step 5 to the end of Step 3 requires agents to pick grep targets (moved/removed/new exports and source-named paths or flags) before grouping and listing facts. Without this shift, [PR #232](source:s1) reports models pause mid-draft for `git grep` and repeat reasoning on the next turn. Decide whether that pre-grouping target constraint is an acceptable trade-off.

Hunk refs for this concern:
- .agents/skills/comprehende/SKILL.md
- skills-next/comprehende/SKILL.md