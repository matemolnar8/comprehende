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

Review concern 01 of 04: Tests that add no signal (`drops`)

The what:

Deletes tests and assertions that repeat a type zod or tsc enforces, a trivial default, a library behaviour, or another test.

Attention (risk):
Two removed assertions checked that no patch text reaches output: `agentClipboardPrompt` with no question, and `formatDigest` with a secret added line. Both functions use fixed templates today, so the checks fail only if a later change adds hunk lines. Decide if the project's no-patch-text rule deserves these guards.

Hunk refs for this concern:
- scripts/pages-review.test.ts
- src/api/agent-md.test.ts@76+31
- src/api/agent-md.test.ts@122+73
- src/api/export.test.ts
- src/cli/args.test.ts
- src/git/name-status.test.ts
- src/git/repo.test.ts
- src/review/batch.test.ts
- src/review/coverage.test.ts
- src/review/digest.test.ts
- src/review/skeleton.test.ts
- src/schema/image.test.ts
- src/schema/lockfile.test.ts
- src/schema/parse.test.ts@38+38
- src/schema/parse.test.ts@61+61
- src/schema/parse.test.ts@111+93
- src/schema/parse.test.ts@191+148
- src/schema/parse.test.ts@205+161
- src/schema/parse.test.ts@248+203
- src/schema/parse.test.ts@397+324
- src/schema/parse.test.ts@716+639
- src/schema/parse.test.ts@747+650
- src/schema/parse.test.ts@768+663
- src/schema/review.schema.test.ts
- src/ui/components/inline-md.test.ts
- src/ui/lib/agent-targets.test.ts
- src/ui/lib/claims.test.ts
- src/ui/lib/inline-md.test.ts
- src/ui/lib/mono-font.test.ts
- src/ui/lib/narrow.test.ts
- src/ui/lib/selection.test.ts@69+69
- src/ui/lib/selection.test.ts@145+134
- src/ui/lib/selection.test.ts@177+163
- src/ui/lib/selection.test.ts@231+216
- src/ui/lib/selection.test.ts@338+319
- src/ui/lib/selection.test.ts@351+331
- src/ui/lib/viewed-files.test.ts