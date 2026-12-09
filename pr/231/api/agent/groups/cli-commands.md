Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 14b7f7f3d05b5a37352c9870be445289aa9f58a9` and `git rev-parse --verify af655dd62e0f7ff5ded78c99df323c10092e2633` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 14b7f7f3d05b5a37352c9870be445289aa9f58a9 af655dd62e0f7ff5ded78c99df323c10092e2633 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  14b7f7f3d05b5a37352c9870be445289aa9f58a9

head               af655dd62e0f7ff5ded78c99df323c10092e2633

Named refs at pin: main ... perf/fast-diff-pregroup

Read the diff:

git diff --find-renames 14b7f7f3d05b5a37352c9870be445289aa9f58a9 af655dd62e0f7ff5ded78c99df323c10092e2633

Review concern 03 of 04: Deduplicated CLI validation, pregroup, and show (`cli-commands`)

Part: diff-passes

The what:

Reuses one diff in `cmdPregroup`, runs `cmdValidate` checks in parallel with cached pin line counts, and fetches `cmdShow` targets concurrently with isolated pathspecs.

Attention (contract):
`coverReview` now defaults `generated` to `documentHasDirRef(document)` and resolves refs with `resolveSource` instead of `pinRange`, dropping `mergeBase`. Because `src/api/live.ts` calls `coverReview` with default options, `file.generated` stays `undefined` for reviews without directory refs; only `src/review/digest.ts` reads `file.generated` at head, so `serve` does not rely on it today.

Depends on:
- 01 Diff probing and optional passes (`diff-pipeline`)
- 02 Linear batch packing and mirror bucketing (`digest-and-batch`)

Hunk refs for this concern:
- src/review/coverage.ts
- src/review/pins.ts
- src/cli/commands.ts
- src/cli/commands.test.ts