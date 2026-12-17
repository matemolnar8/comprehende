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

Review concern 04 of 13: Consolidate schema parsers and metadata (`schema-consolidation`)

Part: Codebase

The what:

Merges `parse.ts` into `review.ts`, `blame-runs.ts` and `buckets.ts` into `hunk-meta.ts`, and `image-diff.ts` into `image.ts`, while tightening schema helpers, skill checkers, and `src/package-root.ts`. Paired schema unit tests update their import paths.

Hunk refs for this concern:
- src/package-root.ts
- src/schema/anchor.ts
- src/schema/blame-runs.ts
- src/schema/blame-runs.test.ts
- src/schema/buckets.ts
- src/schema/cli-pin.ts
- src/schema/hunk-meta.ts
- src/schema/identity.ts
- src/schema/image.ts
- src/schema/image-diff.ts
- src/schema/image.test.ts
- src/schema/lockfile.ts
- src/schema/parse.ts
- src/schema/parse.test.ts
- src/schema/review.ts
- src/schema/skill-structure.ts
- src/schema/skill-sync.ts
- src/schema/source.ts
- src/schema/types.ts