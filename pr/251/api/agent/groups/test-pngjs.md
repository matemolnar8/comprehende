Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 48139876b4b575d08688c0b0eb621d124ffc153a` and `git rev-parse --verify e19d671fe9e68aa7e7ee892a6a9ad159d40eecec` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 48139876b4b575d08688c0b0eb621d124ffc153a e19d671fe9e68aa7e7ee892a6a9ad159d40eecec -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  48139876b4b575d08688c0b0eb621d124ffc153a

head               e19d671fe9e68aa7e7ee892a6a9ad159d40eecec

Named refs at pin: origin/main ... origin/t3/halve-skill-code-length

Read the diff:

git diff --find-renames 48139876b4b575d08688c0b0eb621d124ffc153a e19d671fe9e68aa7e7ee892a6a9ad159d40eecec

Review concern 08 of 13: Adopt pngjs and consolidate test repos (`test-pngjs`)

Part: Codebase

The what:

Replaces the manual CRC32/Paeth PNG codec in `src/test/png.ts` with dev-only `pngjs` (`^7.0.0`) pinned to Node's default deflate settings, and merges `image-repo.ts` and `lockfile-repo.ts` into `init-repo.ts`. [PR #251](source:s1) pins `filterType: 0`, `deflateLevel: -1`, and `deflateStrategy: 0` so fixture SHAs and golden screenshots stay byte-identical.

Attention (tradeoff):
`encodePng` in `src/test/png.ts` pins `pngjs` to `{ colorType: 6, filterType: 0, deflateLevel: -1, deflateStrategy: 0 }` so generated fixture PNG bytes match Node's raw `deflateSync` output ([PR #251](source:s1)). Any future `pngjs` change to chunk writing or zlib defaults would alter fixture commit SHAs and golden screenshots; decide whether accepting that dev-dependency coupling beats maintaining the 122-line codec.

Depends on:
- 05 Consolidate git diff, blob, and blame (`git-consolidation`)
- 06 Consolidate review coverage and drafts (`review-consolidation`)

Hunk refs for this concern:
- package.json@67+68
- package.json@86+89
- src/test/png.ts
- src/test/init-repo.ts
- src/test/image-repo.ts
- src/test/lockfile-repo.ts
- src/test/example-repo.ts
- src/test/covering-document.ts
- src/test/covering-document.test.ts