Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 2d90517e0ff1c7c71c08c610c6c61d997102027b` and `git rev-parse --verify 99bc4d0114fe11be12220982625158df1022d8f5` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b 99bc4d0114fe11be12220982625158df1022d8f5 -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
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

Review concern 01 of 01: Parallel warm contexts, repo reuse, and deterministic readiness (`screenshots-speedup`)

The what:

Groups scenes by (viewport, theme) into 4 parallel contexts, reuses validated cigster-99 checkouts and fresh dist/ builds unless --rebuild is passed, enforces invoked Shiki/image/hunks waits without swallowing timeouts, closes Chromium cleanly on buildRepo errors, and documents reuse in CONTRIBUTING.md.

Attention (tradeoff):
Reusing one page per (viewport, theme) keeps HTTP, V8, font, and Shiki caches warm across scenes; scenes that mutate state clear localStorage and sessionStorage, rewrite the URL with history.replaceState, and reload cleanly.

Hunk refs for this concern:
- scripts/ui-screenshots.ts
- CONTRIBUTING.md