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

Review concern 06 of 13: Consolidate review coverage and drafts (`review-consolidation`)

Part: Codebase

The what:

Merges `anchors.ts` and `pins.ts` into `coverage.ts`, `size.ts` and `skeleton.ts` into `draft.ts`, and `write.ts` into `load.ts`, while refactoring `batch.ts`, `digest.ts`, `refresh.ts`, and `show.ts` into smaller helpers. Paired review unit and property tests update their imports.

Depends on:
- 04 Consolidate schema parsers and metadata (`schema-consolidation`)
- 05 Consolidate git diff, blob, and blame (`git-consolidation`)

Hunk refs for this concern:
- src/review/anchors.ts
- src/review/anchors.test.ts
- src/review/batch.ts
- src/review/coverage.ts
- src/review/coverage-refresh.pbt.test.ts
- src/review/digest.ts
- src/review/draft.ts
- src/review/load.ts
- src/review/pins.ts
- src/review/pins.test.ts
- src/review/refresh.ts
- src/review/refresh.test.ts
- src/review/show.ts
- src/review/size.ts
- src/review/size.test.ts
- src/review/skeleton.ts
- src/review/skeleton.test.ts
- src/review/write.ts