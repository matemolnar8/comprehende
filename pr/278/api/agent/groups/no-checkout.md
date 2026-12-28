Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c0743b98623e30977ca9594aaffc918a803c2206` and `git rev-parse --verify c839844bd8fb689f4889802e6e91db6e24a639f4` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames c0743b98623e30977ca9594aaffc918a803c2206 c839844bd8fb689f4889802e6e91db6e24a639f4 -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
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

Review concern 01 of 01: Publish on an empty worktree (`no-checkout`)

The what:

`withPagesWorktree` adds a detached worktree with no checkout. `loadListing` then writes only the `published.json` files, and `stage` adds only the changed sites.

Attention (contract):
Files that are not on disk stay in the index, so a commit keeps them only because `stage` names each path. A later `git add -A` in this code would delete every other published site from `gh-pages`.

Hunk refs for this concern:
- scripts/pages-review.test.ts
- scripts/pages-review.ts