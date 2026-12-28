Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c0743b98623e30977ca9594aaffc918a803c2206` and `git rev-parse --verify 796c7da7b3b42716665bba1c63c2b1cb44902e45` in this repository.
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

head               796c7da7b3b42716665bba1c63c2b1cb44902e45

Named refs at pin: origin/main ... perf/ui-screenshots-parallel

Read the diff:

git diff --find-renames c0743b98623e30977ca9594aaffc918a803c2206 796c7da7b3b42716665bba1c63c2b1cb44902e45

Commits:
- 796c7da7 perf(screenshots): parallelize scenes, reuse warm browser contexts and fixture repo

The title:

Parallelize ui:screenshots with warm contexts and fix hover flake

The why:

Agent history showed 78.6 minutes spent waiting on pnpm ui:screenshots plus 30s timeouts in startLineComment.

The what (small):

Speeds up PR screenshot capture with 4 parallel warm browser contexts, cached fixture reuse, stale-only rebuilds, and deterministic readiness.

## Review concerns

### 01 Parallel warm contexts, repo reuse, and deterministic readiness (`screenshots-speedup`)

Groups scenes by (viewport, theme) into 4 parallel browser contexts, reuses the cigster-99 worktree when HEAD matches, skips pnpm build when dist/ is fresh unless --rebuild is passed, replaces fixed sleeps with readiness checks, and waits for syntax hydration and blame responses before acting.

Attention (tradeoff):
Reusing one page per (viewport, theme) keeps HTTP, V8, font, and Shiki caches warm across scenes, relying on localStorage.clear() and reload() whenever a scene mutates comments or reuses the same hash. If a future scene mutates other persistent browser state, it would carry over within its bucket.

[groups/screenshots-speedup.md](groups/screenshots-speedup.md)