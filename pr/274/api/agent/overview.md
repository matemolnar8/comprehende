Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c0743b98623e30977ca9594aaffc918a803c2206` and `git rev-parse --verify 41479ad0cc21799a517e208e0d7bd10001d04def` in this repository.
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

head               41479ad0cc21799a517e208e0d7bd10001d04def

Named refs at pin: origin/main ... perf/pages-git-plumbing

Read the diff:

git diff --find-renames c0743b98623e30977ca9594aaffc918a803c2206 41479ad0cc21799a517e208e0d7bd10001d04def

Commits:
- 41479ad0 perf(pages): replace gh-pages worktree checkout with temp-index git plumbing

The title:

Replace gh-pages worktree checkout with temp-index git plumbing

The why:

pages-review.ts accounted for 167.9 minutes of agent wait and scripts/pages-review.test.ts was the second-slowest unit test file at 5.69s.

The what (medium):

Eliminates checking out all 10,661 gh-pages files on every publish or prune (19.7x faster local publish) and tightens Pages deploy polling from 10s to adaptive 2s/5s.

## Review concerns

### 01 Checkout-free temp index and adaptive deploy poll (`pages-plumbing`)

Replaces git worktree add/remove with read-tree, ls-files -s -z, cat-file --batch, hash-object -w --stdin-paths, update-index -z --index-info, write-tree, and commit-tree against a temporary GIT_INDEX_FILE while keeping push-conflict replay intact, and shortens default waitForPagesDeploy polling to 2s for 30s then 5s.

Attention (contract):
All regular files from --dir are staged with mode 100644 and symlinks or .git directories are skipped, matching static web export needs. Git identity is supplied via GIT_AUTHOR/COMMITTER env vars instead of mutating local git config.

[groups/pages-plumbing.md](groups/pages-plumbing.md)