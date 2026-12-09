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

Review concern 01 of 04: Diff probing and optional passes (`diff-pipeline`)

Part: diff-passes

The what:

Probes changed paths with `--no-renames --name-only` before running rename/copy status, resolves commit pairs in parallel, and lets callers skip moved-line and generated-file passes.

Attention (tradeoff):
`diffCache` keys entries by both `moved` and `generated` flags instead of sharing one un-annotated parse across flag combinations. A process that calls `readDiff` on the same SHAs with `{ moved: false }` and later with defaults runs git twice; [PR #231](source:s1) accepts this because `serve` uses the default flags.

Hunk refs for this concern:
- src/git/repo.ts
- src/git/diff.ts