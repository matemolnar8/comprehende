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

Review concern 01 of 04: Batched git blob reads (`batched-blob-reads`)

Part: export-pipeline

The what:

`readBlobs` in `src/git/blob.ts` uses `gitBufferWithInput` to fetch blobs through bounded `git cat-file --batch-check` and `--batch` passes, while `resolveImageBlob` accepts a cached `commonDir` for LFS.

Attention (tradeoff):
`gitBufferWithInput` buffers stdout with no `maxBuffer` cap, relying on `readBlobs` to bound each `--batch` pass via `--batch-check` and 32 MiB chunks (`MAX_BUFFER / 2`). Blobs over 64 MiB become `undefined` (404 in export), matching `readBlob`. Accept caller-enforced chunking rather than a hard stdout limit in `gitBufferWithInput`.

Hunk refs for this concern:
- src/git/exec.ts
- src/git/blob.ts
- src/git/blob.test.ts
- src/git/lfs.ts