Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c0743b98623e30977ca9594aaffc918a803c2206` and `git rev-parse --verify 8d257da5483d0bba0c5adbb331b684196bd41a1d` in this repository.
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

base (merge-base)  c0743b98623e30977ca9594aaffc918a803c2206

head               8d257da5483d0bba0c5adbb331b684196bd41a1d

Named refs at pin: origin/main ... perf/eval-cache-and-concurrency

Read the diff:

git diff --find-renames c0743b98623e30977ca9594aaffc918a803c2206 8d257da5483d0bba0c5adbb331b684196bd41a1d

Commits:
- 8d257da5 perf(eval): skip cached ref fetches, default --jobs to 2, and overlap grader with export

The title:

Skip cached eval ref fetches, default --jobs to 2, and overlap export

The why:

pnpm eval was the #1 agent wait sink at 505.5 minutes all-time (214.2m / 47.5% of recent shell time).

The what (small):

Avoids network git fetches when immutable base and head SHAs are already cached, defaults eval concurrency to 2 jobs, and runs static site export alongside rubric grading.

## Review concerns

### 01 Skip network fetch when base and head are cached (`eval-cache-fetch`)

Checks git cat-file -e for head and base commits before running git fetch --prune in clone.ts and adds an offline regression test deleting the upstream remote.

[groups/eval-cache-fetch.md](groups/eval-cache-fetch.md)

### 02 Default --jobs 2 and overlap export with grading (`eval-concurrency-and-export`)

Changes default eval --jobs from 1 to 2 to match CI and halve default smoke/full run times, overlaps exportStaticSite with runRubricGrader in evalOneCase, and updates args tests and docs/eval.md.

Attention (tradeoff):
Defaulting --jobs to 2 halves wall-clock time on smoke and full eval runs but doubles peak concurrent producer requests; callers hitting tight provider rate limits can still pass --jobs 1.

[groups/eval-concurrency-and-export.md](groups/eval-concurrency-and-export.md)