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

Review concern 05 of 13: Consolidate git diff, blob, and blame (`git-consolidation`)

Part: Codebase

The what:

Merges `name-status.ts` and `quote.ts` into `diff.ts`, `generated.ts`, `lfs.ts`, and `show.ts` into `blob.ts`, and `blame.ts` into `log.ts`, while refactoring the unified diff parser from `FileBuilder` into state helpers. Paired tests update imports and add malformed similarity-index coverage.

Depends on:
- 04 Consolidate schema parsers and metadata (`schema-consolidation`)

Hunk refs for this concern:
- src/git/blame.ts
- src/git/blame.test.ts
- src/git/blob.ts
- src/git/blob.test.ts
- src/git/diff.ts
- src/git/diff.test.ts
- src/git/exec.ts
- src/git/generated.ts
- src/git/generated.test.ts
- src/git/isolation.test.ts
- src/git/lfs.ts
- src/git/lfs.test.ts
- src/git/log.ts
- src/git/moved.ts
- src/git/name-status.ts
- src/git/name-status.test.ts
- src/git/quote.ts
- src/git/quote-diff.pbt.test.ts
- src/git/repo.ts
- src/git/show.ts
- src/git/worktree.test.ts