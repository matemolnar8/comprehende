Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 14b7f7f3d05b5a37352c9870be445289aa9f58a9` and `git rev-parse --verify af655dd62e0f7ff5ded78c99df323c10092e2633` in this repository.
   Done when both objects exist.

2. Choose the relevant review concerns.
   Read Review concerns. Fetch a concern file only when that concern is relevant to the question.
   Done when every concern the question touches has its markdown loaded.

3. Answer from live git.
   Follow those files. Use the why and the what as interpretation. Live git wins when they disagree.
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

Commits:
- af655dd6 Address round 1 review findings in diff, show, moved, and coverage
- c2c3dcad Eliminate redundant git diffs and quadratic hotspots in diff/pregroup/validate

Sources:
- pr PR #231
  https://github.com/matemolnar8/comprehende/pull/231

The title:

CLI: eliminate redundant diff passes and O(N^3) moved-line detection

The why:

[PR #231](source:s1) reports redundant git diff and ref work across `pregroup`, `digest`, `show`, and `validate`, plus O(L^2)/O(N^3) blowups in `markMovedLines` on large or repeated blocks.

The what (large):

Cuts redundant git diffs, ref checks, batch formatting, and mirror sorts across CLI commands, and replaces the O(N^3) moved-line matcher with a left-maximal heap matcher.

## Review concerns

### 01 Diff probing and optional passes (`diff-pipeline`)

Probes changed paths with `--no-renames --name-only` before running rename/copy status, resolves commit pairs in parallel, and lets callers skip moved-line and generated-file passes.

Attention (tradeoff):
`diffCache` keys entries by both `moved` and `generated` flags instead of sharing one un-annotated parse across flag combinations. A process that calls `readDiff` on the same SHAs with `{ moved: false }` and later with defaults runs git twice; [PR #231](source:s1) accepts this because `serve` uses the default flags.

[groups/diff-pipeline.md](groups/diff-pipeline.md)

### 02 Linear batch packing and mirror bucketing (`digest-and-batch`)

Splits digest sizing from patch batching, pre-formats hunks for O(K) file splitting, and buckets mirrors by changed-line shape before sorting.

Attention (tradeoff):
Split pieces in `packBatches` now pad line numbers to the file-wide `lineNumberWidth(file.hunks)` instead of recomputing width per slice. When a file has hunks at lines 10 and 1000 and splits across batches, the first piece uses a 4-column gutter instead of 2; [PR #231](source:s1) accepts the extra padding to pre-format each hunk once in O(K) time.

[groups/digest-and-batch.md](groups/digest-and-batch.md)

### 03 Deduplicated CLI validation, pregroup, and show (`cli-commands`)

Reuses one diff in `cmdPregroup`, runs `cmdValidate` checks in parallel with cached pin line counts, and fetches `cmdShow` targets concurrently with isolated pathspecs.

Attention (contract):
`coverReview` now defaults `generated` to `documentHasDirRef(document)` and resolves refs with `resolveSource` instead of `pinRange`, dropping `mergeBase`. Because `src/api/live.ts` calls `coverReview` with default options, `file.generated` stays `undefined` for reviews without directory refs; only `src/review/digest.ts` reads `file.generated` at head, so `serve` does not rely on it today.

Depends on:
- 01 Diff probing and optional passes (`diff-pipeline`)
- 02 Linear batch packing and mirror bucketing (`digest-and-batch`)

[groups/cli-commands.md](groups/cli-commands.md)

### 04 Heap-based moved-line matcher (`moved-lines`)

Replaces the sorted all-starts matcher in `markMovedLines` with left-maximal run-length matching, a binary max-heap, and path-compressed slot jumps.

Attention (contract):
When a higher-scoring match claims part of an overlapping candidate, `markMovedLines` now re-enqueues every uncovered prefix, middle, or suffix sub-segment with score at least `MOVED_MIN_ALNUM`, breaking score and length ties by left-maximal discovery `order`. Given `delX = [p1, p2, s1, s2]`, `delY = [s1, s2, s3, s4]`, and `add = [p1, p2, s1, s2, s3, s4]`, `delY` claims `[s1..s4]`; the old matcher dropped `delX` whole, whereas the new matcher marks `[p1, p2]` as moved from `delX`.

[groups/moved-lines.md](groups/moved-lines.md)