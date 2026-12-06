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

Review concern 02 of 04: Copy pins loosened to logic (`copy-pins`)

The what:

Tests that pinned whole UI strings now match only the number, path, or order the code computes, so a wording change does not fail them.

Hunk refs for this concern:
- src/api/agent-md.test.ts@1+1
- src/ui/lib/image-stage.test.ts
- src/ui/lib/reading-progress.test.ts
- src/ui/lib/relocation.test.ts
- src/ui/lib/selection.test.ts@162+148