Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 2d90517e0ff1c7c71c08c610c6c61d997102027b` and `git rev-parse --verify 5ebe9c33ec9ead8deb2a00506737ace5b1e59899` in this repository.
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

head               5ebe9c33ec9ead8deb2a00506737ace5b1e59899

Named refs at pin: origin/main ... t3/pages-publish-no-checkout

Read the diff:

git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b 5ebe9c33ec9ead8deb2a00506737ace5b1e59899

Commits:
- 5ebe9c33 fix(pages): keep a republished site in the listing when a prune loses the push
- 2e34e41a Merge remote-tracking branch 'origin/main' into t3/pages-publish-no-checkout
- c839844b perf(pages): publish without checking out every published site

Sources:
- pr PR #278
  https://github.com/matemolnar8/comprehende/pull/278

The title:

Publish to Pages without checking out every site

The what (small):

A Pages publish or prune writes only the site it changes and the listing, on a detached worktree.

## Review concerns

### 01 Publish on an empty worktree (`no-checkout`)

`withPagesWorktree` adds a detached worktree with no checkout. `loadListing` then leaves only the `published.json` files on disk, and `stage` adds only the changed sites and a rewritten listing.

Attention (contract):
Files that are not on disk stay in the index, so a commit keeps them only because `stage` names each path. A later `git add -A` in this code would delete every other published site from `gh-pages`.

[groups/no-checkout.md](groups/no-checkout.md)