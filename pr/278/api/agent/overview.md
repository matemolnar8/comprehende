Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c0743b98623e30977ca9594aaffc918a803c2206` and `git rev-parse --verify c839844bd8fb689f4889802e6e91db6e24a639f4` in this repository.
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

head               c839844bd8fb689f4889802e6e91db6e24a639f4

Named refs at pin: origin/main ... t3/pages-publish-no-checkout

Read the diff:

git diff --find-renames c0743b98623e30977ca9594aaffc918a803c2206 c839844bd8fb689f4889802e6e91db6e24a639f4

Commits:
- c839844b perf(pages): publish without checking out every published site

The title:

Publish to Pages without checking out every site

The what (small):

A Pages publish or prune writes only the site it changes and the listing, on a detached worktree.

## Review concerns

### 01 Publish on an empty worktree (`no-checkout`)

`withPagesWorktree` adds a detached worktree with no checkout. `loadListing` then writes only the `published.json` files, and `stage` adds only the changed sites.

Attention (contract):
Files that are not on disk stay in the index, so a commit keeps them only because `stage` names each path. A later `git add -A` in this code would delete every other published site from `gh-pages`.

[groups/no-checkout.md](groups/no-checkout.md)