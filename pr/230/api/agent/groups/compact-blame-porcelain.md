Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 14b7f7f3d05b5a37352c9870be445289aa9f58a9` and `git rev-parse --verify cdaacafd458824fa37f85fac6809045070604432` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 14b7f7f3d05b5a37352c9870be445289aa9f58a9 cdaacafd458824fa37f85fac6809045070604432 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  14b7f7f3d05b5a37352c9870be445289aa9f58a9

head               cdaacafd458824fa37f85fac6809045070604432

Named refs at pin: origin/main ... origin/perf/parallel-export

Read the diff:

git diff --find-renames 14b7f7f3d05b5a37352c9870be445289aa9f58a9 cdaacafd458824fa37f85fac6809045070604432

Review concern 04 of 04: Compact blame porcelain parsing (`compact-blame-porcelain`)

Part: blame-porcelain

The what:

`blameFile` in `src/git/blame.ts` switches from `--line-porcelain` to `--porcelain`, and `parseBlamePorcelain` caches commit metadata per SHA so repeated lines reuse the first header.

Hunk refs for this concern:
- src/git/blame.ts
- src/git/blame.test.ts