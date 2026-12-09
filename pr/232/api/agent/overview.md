Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 14b7f7f3d05b5a37352c9870be445289aa9f58a9` and `git rev-parse --verify c1ea167b9356f462a0b10c92ebadf3cc040d660f` in this repository.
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

base (merge-base)  14b7f7f3d05b5a37352c9870be445289aa9f58a9

head               c1ea167b9356f462a0b10c92ebadf3cc040d660f

Named refs at pin: origin/main ... origin/perf/parallel-batch-early-grep

Read the diff:

git diff --find-renames 14b7f7f3d05b5a37352c9870be445289aa9f58a9 c1ea167b9356f462a0b10c92ebadf3cc040d660f

Commits:
- c1ea167b Skill: tighten step 3 parallel batches, grep targets, and step 4-6 wording
- c16986a1 perf(skill): parallelize batch reads, move grep before grouping, prefetch body, patch on validate

Sources:
- pr PR #232
  https://github.com/matemolnar8/comprehende/pull/232
- commit c16986a1

The title:

Skill: read diff batches in parallel and run git grep before drafting

The why:

Profiling in [PR #232](source:s1) found serial Step 3 batch reads and mid-draft Step 5 `git grep` pauses were the main turn bottlenecks.

The what (small):

Parallelizes Step 3 diff batch reads, moves outside-diff git grep ahead of grouping, and patches Step 6 validate failures in place.

Things to check:
- Commit [c16986a1](source:s2) claims to prefetch the request body, but Steps 1 and 2 are unchanged at head. [PR #232](source:s1) kept source fetching unchanged so `body.txt` preserves its 10,000-byte cut and `tail` flow.

## Review concerns

### 01 Parallel batch reads and earlier grep (`skill-workflow`)

Rewrites workflow steps 3 through 6 to batch up to 6 `show --batch` calls in parallel, move outside-diff `git grep` before grouping, combine steps 4 and 5 into one turn, and edit `review.json` in place on `validate` failure. Skip `.agents/skills/comprehende/SKILL.md`; it is an identical synced copy of `skills-next/comprehende/SKILL.md`.

Attention (tradeoff):
Moving the outside-diff `git grep` from Step 5 to the end of Step 3 requires agents to pick grep targets (moved/removed/new exports and source-named paths or flags) before grouping and listing facts. Without this shift, [PR #232](source:s1) reports models pause mid-draft for `git grep` and repeat reasoning on the next turn. Decide whether that pre-grouping target constraint is an acceptable trade-off.

[groups/skill-workflow.md](groups/skill-workflow.md)