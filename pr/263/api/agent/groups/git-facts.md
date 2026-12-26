Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 561e9174d277620878f834746e544acd575a0db5` and `git rev-parse --verify 0c71e56b882bd9994a7969ed6d05b143444ca45a` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 561e9174d277620878f834746e544acd575a0db5 0c71e56b882bd9994a7969ed6d05b143444ca45a -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  561e9174d277620878f834746e544acd575a0db5

head               0c71e56b882bd9994a7969ed6d05b143444ca45a

Named refs at pin: 561e9174d277620878f834746e544acd575a0db5 ... 0c71e56b882bd9994a7969ed6d05b143444ca45a

Read the diff:

git diff --find-renames 561e9174d277620878f834746e544acd575a0db5 0c71e56b882bd9994a7969ed6d05b143444ca45a

Review concern 01 of 03: Compute exact universal Git facts (`git-facts`)

The what:

Adds `readFacts` and `formatFacts` to compute bounded, universal Git verification facts in one batched blob read and one repo-wide `git grep`.

Attention (contract):
`readFacts` caps export grep targets at 24 symbols (`MAX_GREP_SYMBOLS`) and total output at 4,000 characters (`MAX_FACTS_CHARS`), placing `unchecked exports` and `checked exports with no outside callers` first so the agent knows which symbols still need manual `git grep`. Confirm whether the 24-symbol and 4,000-character caps fit typical large diffs.

Hunk refs for this concern:
- src/review/facts.ts
- src/review/facts.test.ts