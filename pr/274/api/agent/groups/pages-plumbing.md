Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c0743b98623e30977ca9594aaffc918a803c2206` and `git rev-parse --verify 41479ad0cc21799a517e208e0d7bd10001d04def` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames c0743b98623e30977ca9594aaffc918a803c2206 41479ad0cc21799a517e208e0d7bd10001d04def -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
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

Review concern 01 of 01: Checkout-free temp index and adaptive deploy poll (`pages-plumbing`)

The what:

Replaces git worktree add/remove with read-tree, ls-files -s -z, cat-file --batch, hash-object -w --stdin-paths, update-index -z --index-info, write-tree, and commit-tree against a temporary GIT_INDEX_FILE while keeping push-conflict replay intact, and shortens default waitForPagesDeploy polling to 2s for 30s then 5s.

Attention (contract):
All regular files from --dir are staged with mode 100644 and symlinks or .git directories are skipped, matching static web export needs. Git identity is supplied via GIT_AUTHOR/COMMITTER env vars instead of mutating local git config.

Hunk refs for this concern:
- scripts/pages-review.ts