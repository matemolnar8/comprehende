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

Review concern 03 of 04: Parallel export and Shiki copy filter (`parallel-export`)

Part: export-pipeline

The what:

`exportStaticSite` in `src/api/snapshot.ts` preloads blobs into `RenderCache`, excludes unused Shiki chunks via `unusedHighlighterChunkPaths` during `cp`, and writes API snapshots in a bounded worker pool alongside the UI copy.

Attention (tradeoff):
`writeResources` caps render workers at `min(availableParallelism(), 8)` and pending writes at `32`, running concurrently with `cp` and draining all work via `Promise.allSettled` on failure. Concurrency cuts export time 3.16x in [PR #230](source:s1) at the cost of higher concurrent git-process and file-descriptor use. Confirm these caps fit target environments.

Depends on:
- 01 Batched git blob reads (`batched-blob-reads`)
- 02 Render cache and diff-file index (`render-cache-and-lookup`)

Hunk refs for this concern:
- src/api/snapshot.ts
- src/api/shiki-langs.ts
- src/api/shiki-langs.test.ts