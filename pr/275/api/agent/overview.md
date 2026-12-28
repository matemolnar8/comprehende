Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 2d90517e0ff1c7c71c08c610c6c61d997102027b` and `git rev-parse --verify 41b7ae6aa23fc500bba46d65cb8fbb9f7eae6d21` in this repository.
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

base (merge-base)  2d90517e0ff1c7c71c08c610c6c61d997102027b

head               41b7ae6aa23fc500bba46d65cb8fbb9f7eae6d21

Named refs at pin: origin/main ... perf/eval-cache-and-concurrency

Read the diff:

git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b 41b7ae6aa23fc500bba46d65cb8fbb9f7eae6d21

Commits:
- 41b7ae6a fix(eval): prove warm cache skips fetch and keep both concurrent artifact errors
- 18c429be Merge remote-tracking branch 'origin/main' into perf/eval-cache-and-concurrency
- 8d257da5 perf(eval): skip cached ref fetches, default --jobs to 2, and overlap grader with export

The title:

Skip cached eval ref fetches, default --jobs to 2, and overlap export

The why:

pnpm eval was the #1 agent wait sink at 505.5 minutes all-time (47.5% of recent shell time).

The what (small):

Skips network git fetches when immutable base and head SHAs already exist in the bare cache (7.42x faster warm clone), defaults --jobs to 2, and overlaps static export with rubric grading.

## Review concerns

### 01 Skip network fetch when base and head are cached (`eval-cache-fetch`)

Extracts hasCommit(bare, sha) to return early before git fetch --prune when both commits exist in the bare cache, and proves both warm skip (no remote fetch or FETCH_HEAD) and single-missing-commit fall-through in clone.test.ts.

[groups/eval-cache-fetch.md](groups/eval-cache-fetch.md)

### 02 Default --jobs 2 and overlap export with grading (`eval-concurrency-and-export`)

Changes default eval --jobs from 1 to 2, overlaps exportStaticSite with runRubricGrader while joining any concurrent artifact errors deterministically, and updates args tests and docs/eval.md.

Attention (tradeoff):
Defaulting --jobs to 2 halves wall-clock time on multi-case runs at 2x peak concurrent producer requests (callers can still pass --jobs 1), and exportTask now runs alongside gradeTask even if packet creation throws.

[groups/eval-concurrency-and-export.md](groups/eval-concurrency-and-export.md)