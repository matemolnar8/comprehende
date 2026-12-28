Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c0743b98623e30977ca9594aaffc918a803c2206` and `git rev-parse --verify 8e71b07397b3071013a754aee11aaef76cdd261e` in this repository.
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

head               8e71b07397b3071013a754aee11aaef76cdd261e

Named refs at pin: origin/main ... perf/vitest-isolate-and-fixture-cache

Read the diff:

git diff --find-renames c0743b98623e30977ca9594aaffc918a803c2206 8e71b07397b3071013a754aee11aaef76cdd261e

Commits:
- 8e71b073 perf(test): enable Vitest isolate:false, cache example-repo template, and parallelize export checks

The title:

Enable Vitest isolate:false and cache example-repo fixture template

The why:

Unit tests accounted for 45.9 minutes of agent wait, dominated by 120 isolated worker boots and ~40 repeated createExampleRepo git builds.

The what (small):

Cuts full 120-file Vitest runs from 20.7s to 6.7s–7.9s via isolate:false, a per-worker createExampleRepo template cache, parallel export test fetches, and two isolation leak fixes.

## Review concerns

### 01 Fix cross-file global and module leaks (`test-isolation-fixes`)

Restores Node's built-in globalThis.navigator with vi.stubGlobal/vi.unstubAllGlobals in copy-text.test.ts and injects runAgent into runRubricGrader instead of vi.mock('./musecode.ts').

[groups/test-isolation-fixes.md](groups/test-isolation-fixes.md)

### 02 Enable isolate:false, cache example-repo, and parallelize export fetches (`vitest-speedups`)

Sets test.isolate: false in vite.config.ts, builds createExampleRepo once per worker and copies it on disk via fs.cp, and runs live-vs-exported resource fetches concurrently in export.test.ts.

Attention (risk):
Setting test.isolate: false shares worker global and module state across test files. Existing tests passed 5 consecutive full runs (including 3 shuffled orders), but any future test that mutates globals, env vars, or module singletons without cleanup can now leak into sibling test files.

Depends on:
- 01 Fix cross-file global and module leaks (`test-isolation-fixes`)

[groups/vitest-speedups.md](groups/vitest-speedups.md)