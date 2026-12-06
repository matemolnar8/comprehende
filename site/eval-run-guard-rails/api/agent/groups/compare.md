Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 5c8d19b8fb10155bfae6dac665737e878ccfc0dd` and `git rev-parse --verify c63f900d2b7352d78495be20b5ce8cfeef45d360` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 5c8d19b8fb10155bfae6dac665737e878ccfc0dd c63f900d2b7352d78495be20b5ce8cfeef45d360 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  5c8d19b8fb10155bfae6dac665737e878ccfc0dd

head               c63f900d2b7352d78495be20b5ce8cfeef45d360

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 5c8d19b8fb10155bfae6dac665737e878ccfc0dd c63f900d2b7352d78495be20b5ce8cfeef45d360

Review concern 05 of 05: pnpm eval:compare (`compare`)

Part: Compare runs

The what:

`compare.ts` parses two `summary.json` files with zod (including `infraStop`) and prints min, median, and max per case and for the run total, with lost trials counted apart. It refuses runs with a different case set, producer, effort, or grader unless `--force`.

Hunk refs for this concern:
- scripts/eval/compare.ts
- scripts/eval/compare.test.ts
- package.json
- docs/eval.md@20+20