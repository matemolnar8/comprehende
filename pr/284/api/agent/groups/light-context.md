Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c0743b98623e30977ca9594aaffc918a803c2206` and `git rev-parse --verify afde511e5c7c8e473afcb024596e3c01ca0f1b2c` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames c0743b98623e30977ca9594aaffc918a803c2206 afde511e5c7c8e473afcb024596e3c01ca0f1b2c -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  c0743b98623e30977ca9594aaffc918a803c2206

head               afde511e5c7c8e473afcb024596e3c01ca0f1b2c

Named refs at pin: origin/main ... perf/serve-light-context

Read the diff:

git diff --find-renames c0743b98623e30977ca9594aaffc918a803c2206 afde511e5c7c8e473afcb024596e3c01ca0f1b2c

Review concern 01 of 01: Small context for diff requests (`light-context`)

The what:

`renderPinned` picks the context from the resource kind. `openDiff` joins the document with the diff; `openReview` adds commits, repository, themes, stale pins, and the previous review for `review` and `agent-md`. `renderDiffResource` accepts only `ReviewContext`, so a diff request cannot read the rest.

Attention (contract):
A broken `theme.json` or `previous` review now fails only `review.json` and the agent files. Before, `openReview` ran for each request, so a theme broken while the page is open also gave 500 on `api/hunks/<group>.json`; at head that request returns 200 and the error shows on the next page load. Decide if a page that keeps working until reload is what you want.

Hunk refs for this concern:
- src/api/live.test.ts
- src/api/live.ts
- src/api/snapshot.ts
- src/cli/main.ts
- src/server/http.test.ts
- src/server/http.ts