Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c0743b98623e30977ca9594aaffc918a803c2206` and `git rev-parse --verify 6f8eebee511bfd3ea1230a5e95ae630ddf63ada9` in this repository.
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

head               6f8eebee511bfd3ea1230a5e95ae630ddf63ada9

Named refs at pin: origin/main ... t3/tests-reuse-workers

Read the diff:

git diff --find-renames c0743b98623e30977ca9594aaffc918a803c2206 6f8eebee511bfd3ea1230a5e95ae630ddf63ada9

Commits:
- 6f8eebee perf(test): reuse test workers, for about 45% less CPU per run

The title:

Reuse test workers across test files

The what (small):

Vitest runs many test files in each worker instead of one process per file.

## Review concerns

### 01 Shared workers, and tests that clean up (`reuse`)

`isolate: false` turns on worker reuse. The two tests that relied on a fresh process now restore or avoid shared state.

Attention (tradeoff):
Test files in one worker now share globals and `process.env`. A test that does not put them back can fail another file, and only for some file orders. 25 full runs in random order passed.

[groups/reuse.md](groups/reuse.md)