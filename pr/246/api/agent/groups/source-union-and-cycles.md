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

Review concern 01 of 08: Source union, cycle check, and partial guard (`source-union-and-cycles`)

Part: Schema and boundaries

The what:

Turns `Source` into a Zod discriminated union, rejects `dependsOn` cycles iteratively, drops legacy `tickets`, and adds a compile-time field reminder to `extractPartialReview`.

Attention (contract):
`reviewDocumentSchema` drops the legacy top-level `tickets` field (deprecated since 0.7.0) and now rejects cyclic `dependsOn` graphs. Any old `review.json` still using `tickets` fails parsing with an unknown-field error instead of migrating into `sources`.

Hunk refs for this concern:
- src/schema/review.ts
- src/schema/types.ts
- src/schema/source.ts
- src/schema/parse.ts
- src/schema/parse.test.ts