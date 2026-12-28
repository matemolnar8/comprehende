Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 2d90517e0ff1c7c71c08c610c6c61d997102027b` and `git rev-parse --verify f74a997744279d7ef2f165416eee67d1d728c851` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b f74a997744279d7ef2f165416eee67d1d728c851 -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  2d90517e0ff1c7c71c08c610c6c61d997102027b

head               f74a997744279d7ef2f165416eee67d1d728c851

Named refs at pin: origin/main ... perf/vitest-isolate-and-fixture-cache

Read the diff:

git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b f74a997744279d7ef2f165416eee67d1d728c851

Review concern 02 of 02: Enable isolate:false, cache example-repo with global teardown, and parallelize export checks (`vitest-speedups`)

The what:

Sets test.isolate: false and globalSetup in vite.config.ts, owns one run-scoped temp parent in vitest-global-setup.ts so worker SIGTERM leaves 0 leaked templates, caches createExampleRepo per worker via fs.cp, and runs live-vs-export fetches concurrently.

Attention (risk):
Setting test.isolate: false shares worker module caches and globals across test files. All 120 files passed 2 consecutive shuffled runs, but future tests that mutate globals/env without restoring or call vi.mock can leak into sibling files.

Depends on:
- 01 Fix cross-file global, env, and module mock leaks (`test-isolation-fixes`)

Hunk refs for this concern:
- vite.config.ts
- src/test/vitest-global-setup.ts
- src/test/example-repo.ts
- src/api/export.test.ts