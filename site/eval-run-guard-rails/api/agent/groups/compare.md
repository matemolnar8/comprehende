Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 818e31a91156cc43fc01b73dd487a58c2ef4c2eb` and `git rev-parse --verify bf9518c41cb648c96e455c594b1dfdfee6c2674f` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb bf9518c41cb648c96e455c594b1dfdfee6c2674f -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  818e31a91156cc43fc01b73dd487a58c2ef4c2eb

head               bf9518c41cb648c96e455c594b1dfdfee6c2674f

Named refs at pin: origin/main ... origin/t3/eval-run-guard-rails

Read the diff:

git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb bf9518c41cb648c96e455c594b1dfdfee6c2674f

Review concern 05 of 05: pnpm eval:compare (`compare`)

Part: Compare runs

The what:

`compare.ts` parses two `summary.json` files with zod and prints min, median, and max per case and for the run total, with lost trials counted apart. It refuses runs with a different case set, producer, effort, or grader unless `--force`.

Hunk refs for this concern:
- scripts/eval/compare.ts
- scripts/eval/compare.test.ts
- package.json
- docs/eval.md@20+20