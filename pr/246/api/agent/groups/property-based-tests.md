Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify a7b80ed677805cf1f4023d3912ffc69abafadda1` and `git rev-parse --verify c9676662baec904879fec754e58dc5e088949c64` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames a7b80ed677805cf1f4023d3912ffc69abafadda1 c9676662baec904879fec754e58dc5e088949c64 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  a7b80ed677805cf1f4023d3912ffc69abafadda1

head               c9676662baec904879fec754e58dc5e088949c64

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames a7b80ed677805cf1f4023d3912ffc69abafadda1 c9676662baec904879fec754e58dc5e088949c64

Review concern 07 of 08: fast-check property suites (`property-based-tests`)

Part: PBT and UI fuzzing

The what:

Adds `fast-check` as a devDependency and seven property-based test suites covering git diff/quote parsing, moved-line matching, hunk identity, coverage/refresh, batch packing, focus/markdown slicing, and API paths.

Hunk refs for this concern:
- package.json
- src/git/moved.pbt.test.ts
- src/git/quote-diff.pbt.test.ts
- src/schema/identity.pbt.test.ts
- src/review/coverage-refresh.pbt.test.ts
- src/review/batch.pbt.test.ts
- src/ui/lib/focus-markdown.pbt.test.ts
- src/api/paths.pbt.test.ts