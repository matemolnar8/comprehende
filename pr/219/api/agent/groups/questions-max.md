Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 818e31a91156cc43fc01b73dd487a58c2ef4c2eb` and `git rev-parse --verify ff8bcb03b9f88fce635a9b492f13d501e1c572d3` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb ff8bcb03b9f88fce635a9b492f13d501e1c572d3 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  818e31a91156cc43fc01b73dd487a58c2ef4c2eb

head               ff8bcb03b9f88fce635a9b492f13d501e1c572d3

Named refs at pin: origin/main ... origin/t3/skill-structure-checks

Read the diff:

git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb ff8bcb03b9f88fce635a9b492f13d501e1c572d3

Review concern 01 of 02: Named questions limit (`questions-max`)

The why:

The skill states this number, so a [named constant](source:s3) lets a test compare them.

The what:

`QUESTIONS_MAX` in `types.ts` replaces the literal `2` in the questions schema, its error, and its description.

Hunk refs for this concern:
- src/schema/types.ts
- src/schema/review.ts