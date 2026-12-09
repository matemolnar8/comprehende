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

Review concern 02 of 04: Render cache and diff-file index (`render-cache-and-lookup`)

Part: export-pipeline

The what:

`src/api/live.ts` adds `RenderCache`, indexes diff files in a `WeakMap`, and unifies side lookups in `resolveSideLookup` and `resourceBlobSpec` so export can preload blobs and reuse payloads. Live `serve` passes no cache and keeps single-blob reads.

Attention (contract):
When `cache.blobs` records `undefined` for a missing or oversize blob (`head:big.bin`), `readCachedBlob` throws `blob not found: <ref>:<path>` instead of git stderr, which `filePayload` and `imagePayload` turn into a 404. `export` skips all 404s via `isUnavailableSnapshot`, and `serve` passes no cache. Confirm that simplified error text is acceptable for cached callers.

Depends on:
- 01 Batched git blob reads (`batched-blob-reads`)

Hunk refs for this concern:
- src/api/live.ts