Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c0743b98623e30977ca9594aaffc918a803c2206` and `git rev-parse --verify 8e71b07397b3071013a754aee11aaef76cdd261e` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames c0743b98623e30977ca9594aaffc918a803c2206 8e71b07397b3071013a754aee11aaef76cdd261e -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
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

Review concern 02 of 02: Enable isolate:false, cache example-repo, and parallelize export fetches (`vitest-speedups`)

The what:

Sets test.isolate: false in vite.config.ts, builds createExampleRepo once per worker and copies it on disk via fs.cp, and runs live-vs-exported resource fetches concurrently in export.test.ts.

Attention (risk):
Setting test.isolate: false shares worker global and module state across test files. Existing tests passed 5 consecutive full runs (including 3 shuffled orders), but any future test that mutates globals, env vars, or module singletons without cleanup can now leak into sibling test files.

Depends on:
- 01 Fix cross-file global and module leaks (`test-isolation-fixes`)

Hunk refs for this concern:
- vite.config.ts
- src/test/example-repo.ts
- src/api/export.test.ts