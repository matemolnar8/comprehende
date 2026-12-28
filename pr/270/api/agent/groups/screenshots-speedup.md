Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c0743b98623e30977ca9594aaffc918a803c2206` and `git rev-parse --verify 796c7da7b3b42716665bba1c63c2b1cb44902e45` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames c0743b98623e30977ca9594aaffc918a803c2206 796c7da7b3b42716665bba1c63c2b1cb44902e45 -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  c0743b98623e30977ca9594aaffc918a803c2206

head               796c7da7b3b42716665bba1c63c2b1cb44902e45

Named refs at pin: origin/main ... perf/ui-screenshots-parallel

Read the diff:

git diff --find-renames c0743b98623e30977ca9594aaffc918a803c2206 796c7da7b3b42716665bba1c63c2b1cb44902e45

Review concern 01 of 01: Parallel warm contexts, repo reuse, and deterministic readiness (`screenshots-speedup`)

The what:

Groups scenes by (viewport, theme) into 4 parallel browser contexts, reuses the cigster-99 worktree when HEAD matches, skips pnpm build when dist/ is fresh unless --rebuild is passed, replaces fixed sleeps with readiness checks, and waits for syntax hydration and blame responses before acting.

Attention (tradeoff):
Reusing one page per (viewport, theme) keeps HTTP, V8, font, and Shiki caches warm across scenes, relying on localStorage.clear() and reload() whenever a scene mutates comments or reuses the same hash. If a future scene mutates other persistent browser state, it would carry over within its bucket.

Hunk refs for this concern:
- scripts/ui-screenshots.ts