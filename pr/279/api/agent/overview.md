Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 2d90517e0ff1c7c71c08c610c6c61d997102027b` and `git rev-parse --verify 9498a9aec94ec18a3736ad64f80978e2dc545d1f` in this repository.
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

head               9498a9aec94ec18a3736ad64f80978e2dc545d1f

Named refs at pin: origin/main ... t3/tests-reuse-workers

Read the diff:

git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b 9498a9aec94ec18a3736ad64f80978e2dc545d1f

Commits:
- 9498a9ae test: undo stubs and spies between tests that share a worker
- f7a16e32 refactor(eval): make the grader's agent a required argument
- 79cde773 docs(test): correct the CPU cost of one process per test file
- c53f7d4f Merge remote-tracking branch 'origin/main' into t3/tests-reuse-workers
- 6f8eebee perf(test): reuse test workers, for about 45% less CPU per run

Sources:
- pr PR #279
  https://github.com/matemolnar8/comprehende/pull/279

The title:

Reuse test workers across test files

The what (small):

Vitest runs many test files in each worker instead of one process per file.

## Review concerns

### 01 Shared workers, and tests that clean up (`reuse`)

`isolate: false` turns on worker reuse. The two tests that relied on a fresh process now restore or avoid shared state.

Attention (tradeoff):
Test files in one worker now share globals, `process.env`, and loaded modules. Vitest undoes `vi` stubs and spies before each test, but a test that changes anything else and does not put it back can fail another file, and only for some file orders.

[groups/reuse.md](groups/reuse.md)