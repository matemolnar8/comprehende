Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c0743b98623e30977ca9594aaffc918a803c2206` and `git rev-parse --verify afde511e5c7c8e473afcb024596e3c01ca0f1b2c` in this repository.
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

head               afde511e5c7c8e473afcb024596e3c01ca0f1b2c

Named refs at pin: origin/main ... perf/serve-light-context

Read the diff:

git diff --find-renames c0743b98623e30977ca9594aaffc918a803c2206 afde511e5c7c8e473afcb024596e3c01ca0f1b2c

Commits:
- afde511e perf(serve): read only what each request needs

Sources:
- transcript Task Fewer git spawns per request, no new cache, `review.json` still read from disk each time.

The title:

Serve reads only what each request needs

The why:

[The task](source:s1) says `serve` opened the whole review for every API request, and that hunks, file, blame, image, and patch requests use none of the extra reads.

The what (small):

`serve` gives hunks, file, blame, image, and patch requests a small context, and builds the full one only for `review.json` and the agent files.

## Review concerns

### 01 Small context for diff requests (`light-context`)

`renderPinned` picks the context from the resource kind. `openDiff` joins the document with the diff; `openReview` adds commits, repository, themes, stale pins, and the previous review for `review` and `agent-md`. `renderDiffResource` accepts only `ReviewContext`, so a diff request cannot read the rest.

Attention (contract):
A broken `theme.json` or `previous` review now fails only `review.json` and the agent files. Before, `openReview` ran for each request, so a theme broken while the page is open also gave 500 on `api/hunks/<group>.json`; at head that request returns 200 and the error shows on the next page load. Decide if a page that keeps working until reload is what you want.

[groups/light-context.md](groups/light-context.md)