Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 2d90517e0ff1c7c71c08c610c6c61d997102027b` and `git rev-parse --verify 99bc4d0114fe11be12220982625158df1022d8f5` in this repository.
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

head               99bc4d0114fe11be12220982625158df1022d8f5

Named refs at pin: origin/main ... perf/ui-screenshots-parallel

Read the diff:

git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b 99bc4d0114fe11be12220982625158df1022d8f5

Commits:
- 99bc4d01 fix(screenshots): invoke syntax wait IIFE, close browser on buildRepo error, and harden nav/cache checks
- b3bd7b95 refactor(screenshots): include directory mtimes in freshness check and clarify dirtyState name
- b3d0e329 Merge remote-tracking branch 'origin/main' into perf/ui-screenshots-parallel
- 796c7da7 perf(screenshots): parallelize scenes, reuse warm browser contexts and fixture repo

The title:

Parallelize ui:screenshots with warm contexts and deterministic waits

The why:

Agent history showed 78.6 minutes spent waiting on pnpm ui:screenshots plus intermittent hover flakes before Shiki hydrated.

The what (small):

Cuts pnpm ui:screenshots from 24.96s to 7.13s using 4 parallel warm browser contexts, atomic cigster-99 fixture reuse, stale-only rebuilds, and deterministic Shiki/image readiness.

## Review concerns

### 01 Parallel warm contexts, repo reuse, and deterministic readiness (`screenshots-speedup`)

Groups scenes by (viewport, theme) into 4 parallel contexts, reuses validated cigster-99 checkouts and fresh dist/ builds unless --rebuild is passed, enforces invoked Shiki/image/hunks waits without swallowing timeouts, closes Chromium cleanly on buildRepo errors, and documents reuse in CONTRIBUTING.md.

Attention (tradeoff):
Reusing one page per (viewport, theme) keeps HTTP, V8, font, and Shiki caches warm across scenes; scenes that mutate state clear localStorage and sessionStorage, rewrite the URL with history.replaceState, and reload cleanly.

[groups/screenshots-speedup.md](groups/screenshots-speedup.md)