Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 14b7f7f3d05b5a37352c9870be445289aa9f58a9` and `git rev-parse --verify cdaacafd458824fa37f85fac6809045070604432` in this repository.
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

head               cdaacafd458824fa37f85fac6809045070604432

Named refs at pin: origin/main ... origin/perf/parallel-export

Read the diff:

git diff --find-renames 14b7f7f3d05b5a37352c9870be445289aa9f58a9 cdaacafd458824fa37f85fac6809045070604432

Commits:
- cdaacafd Export: bound cat-file batch memory, settle failures, and deduplicate side lookup
- 55a14d10 Export: batch blob reads, filter Shiki chunks before copy, and parallelize rendering

Sources:
- pr PR #230 Cut static export time 3.16x with byte-identical output.
  https://github.com/matemolnar8/comprehende/pull/230

The title:

Export: cut static site export time by 3x with batched git reads and parallel rendering

The why:

Static export in [PR #230](source:s1) ran git reads, blames, and writes one at a time, copied unused Shiki chunks, and rebuilt payloads per group, taking 7.5 seconds on a 287-file diff.

The what (large):

Speeds up static site export by batching blob reads, caching lookups, filtering Shiki chunks during copy, running resource writes in parallel, and switching git blame to compact porcelain output.

## Review concerns

### 01 Batched git blob reads (`batched-blob-reads`)

`readBlobs` in `src/git/blob.ts` uses `gitBufferWithInput` to fetch blobs through bounded `git cat-file --batch-check` and `--batch` passes, while `resolveImageBlob` accepts a cached `commonDir` for LFS.

Attention (tradeoff):
`gitBufferWithInput` buffers stdout with no `maxBuffer` cap, relying on `readBlobs` to bound each `--batch` pass via `--batch-check` and 32 MiB chunks (`MAX_BUFFER / 2`). Blobs over 64 MiB become `undefined` (404 in export), matching `readBlob`. Accept caller-enforced chunking rather than a hard stdout limit in `gitBufferWithInput`.

[groups/batched-blob-reads.md](groups/batched-blob-reads.md)

### 02 Render cache and diff-file index (`render-cache-and-lookup`)

`src/api/live.ts` adds `RenderCache`, indexes diff files in a `WeakMap`, and unifies side lookups in `resolveSideLookup` and `resourceBlobSpec` so export can preload blobs and reuse payloads. Live `serve` passes no cache and keeps single-blob reads.

Attention (contract):
When `cache.blobs` records `undefined` for a missing or oversize blob (`head:big.bin`), `readCachedBlob` throws `blob not found: <ref>:<path>` instead of git stderr, which `filePayload` and `imagePayload` turn into a 404. `export` skips all 404s via `isUnavailableSnapshot`, and `serve` passes no cache. Confirm that simplified error text is acceptable for cached callers.

Depends on:
- 01 Batched git blob reads (`batched-blob-reads`)

[groups/render-cache-and-lookup.md](groups/render-cache-and-lookup.md)

### 03 Parallel export and Shiki copy filter (`parallel-export`)

`exportStaticSite` in `src/api/snapshot.ts` preloads blobs into `RenderCache`, excludes unused Shiki chunks via `unusedHighlighterChunkPaths` during `cp`, and writes API snapshots in a bounded worker pool alongside the UI copy.

Attention (tradeoff):
`writeResources` caps render workers at `min(availableParallelism(), 8)` and pending writes at `32`, running concurrently with `cp` and draining all work via `Promise.allSettled` on failure. Concurrency cuts export time 3.16x in [PR #230](source:s1) at the cost of higher concurrent git-process and file-descriptor use. Confirm these caps fit target environments.

Depends on:
- 01 Batched git blob reads (`batched-blob-reads`)
- 02 Render cache and diff-file index (`render-cache-and-lookup`)

[groups/parallel-export.md](groups/parallel-export.md)

### 04 Compact blame porcelain parsing (`compact-blame-porcelain`)

`blameFile` in `src/git/blame.ts` switches from `--line-porcelain` to `--porcelain`, and `parseBlamePorcelain` caches commit metadata per SHA so repeated lines reuse the first header.

[groups/compact-blame-porcelain.md](groups/compact-blame-porcelain.md)