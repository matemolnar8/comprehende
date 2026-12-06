Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 818e31a91156cc43fc01b73dd487a58c2ef4c2eb` and `git rev-parse --verify 307cd903585ef85398010af8cf20af193a95b00c` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb 307cd903585ef85398010af8cf20af193a95b00c -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  818e31a91156cc43fc01b73dd487a58c2ef4c2eb

head               307cd903585ef85398010af8cf20af193a95b00c

Named refs at pin: origin/main ... t3/trim-tests

Read the diff:

git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb 307cd903585ef85398010af8cf20af193a95b00c

Review concern 04 of 04: Code only tests used (`dead-code`)

The what:

Deletes `isImageSlot`, `formatHunkRef`, `hunkRangeLabel`, and a no-op theme branch, with the tests that called them.

Hunk refs for this concern:
- src/api/agent-md.ts
- src/schema/identity.ts
- src/schema/hunk-meta.ts
- src/ui/lib/theme.ts
- src/api/agent-md.test.ts@1+1
- src/schema/parse.test.ts@7+7
- src/schema/parse.test.ts@786+681
- src/ui/lib/theme.test.ts