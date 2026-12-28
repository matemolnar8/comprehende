Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 2d90517e0ff1c7c71c08c610c6c61d997102027b` and `git rev-parse --verify f74a997744279d7ef2f165416eee67d1d728c851` in this repository.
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

head               f74a997744279d7ef2f165416eee67d1d728c851

Named refs at pin: origin/main ... perf/vitest-isolate-and-fixture-cache

Read the diff:

git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b f74a997744279d7ef2f165416eee67d1d728c851

Commits:
- f74a9977 fix(test): clean up worker example-repo templates via Vitest globalSetup
- 78a69961 fix(test): clear cached templateRepo promise if buildExampleRepo rejects
- 3aa95884 Merge remote-tracking branch 'origin/main' into perf/vitest-isolate-and-fixture-cache
- 8e71b073 perf(test): enable Vitest isolate:false, cache example-repo template, and parallelize export checks

The title:

Enable Vitest isolate:false and cache example-repo fixture template

The why:

Unit tests accounted for 45.9 minutes of agent wait time, dominated by 120 isolated worker boots and ~40 repeated 14-subprocess createExampleRepo builds.

The what (small):

Cuts full 120-file Vitest runs from 10.22s to 6.07s via isolate:false, a run-scoped globalSetup parent for per-worker example-repo caching, parallel export test fetches, and cross-file leak fixes.

## Review concerns

### 01 Fix cross-file global, env, and module mock leaks (`test-isolation-fixes`)

Restores Node's globalThis.navigator via vi.stubGlobal/vi.unstubAllGlobals in copy-text.test.ts, restores prior GIT_CONFIG_* env vars in clone.test.ts, and injects runAgent into runRubricGrader instead of vi.mock('./musecode.ts').

[groups/test-isolation-fixes.md](groups/test-isolation-fixes.md)

### 02 Enable isolate:false, cache example-repo with global teardown, and parallelize export checks (`vitest-speedups`)

Sets test.isolate: false and globalSetup in vite.config.ts, owns one run-scoped temp parent in vitest-global-setup.ts so worker SIGTERM leaves 0 leaked templates, caches createExampleRepo per worker via fs.cp, and runs live-vs-export fetches concurrently.

Attention (risk):
Setting test.isolate: false shares worker module caches and globals across test files. All 120 files passed 2 consecutive shuffled runs, but future tests that mutate globals/env without restoring or call vi.mock can leak into sibling files.

Depends on:
- 01 Fix cross-file global, env, and module mock leaks (`test-isolation-fixes`)

[groups/vitest-speedups.md](groups/vitest-speedups.md)