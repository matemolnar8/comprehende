Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 2d90517e0ff1c7c71c08c610c6c61d997102027b` and `git rev-parse --verify 0ccebbb928f6d42a225f0cc4f57cee475b18b6a9` in this repository.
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

head               0ccebbb928f6d42a225f0cc4f57cee475b18b6a9

Named refs at pin: origin/main ... perf/pages-git-plumbing

Read the diff:

git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b 0ccebbb928f6d42a225f0cc4f57cee475b18b6a9

Commits:
- 0ccebbb9 fix(pages): resolve --dir, pass --no-filters, reuse git helpers, and add plumbing tests
- 340e92f3 Merge remote-tracking branch 'origin/main' into perf/pages-git-plumbing
- 41479ad0 perf(pages): replace gh-pages worktree checkout with temp-index git plumbing

The title:

Replace gh-pages worktree checkout with temp-index git plumbing

The why:

scripts/pages-review.ts accounted for 167.9 minutes of agent wait time and collided when sibling worktrees checked out gh-pages simultaneously.

The what (medium):

Cuts local gh-pages publish on a 10,661-file branch from 3.45s to 0.41s (8.41x) and eliminates concurrent worktree collisions using checkout-free temp-index git plumbing.

## Review concerns

### 01 Allow optional env override in gitBufferWithInput (`git-exec-env`)

Adds an optional options?: { env?: NodeJS.ProcessEnv } parameter to gitBufferWithInput in src/git/exec.ts so pages plumbing can pass GIT_INDEX_FILE without duplicating subprocess helpers.

[groups/git-exec-env.md](groups/git-exec-env.md)

### 02 Checkout-free temp-index publish/prune and plumbing tests (`pages-plumbing`)

Replaces git worktree add/remove with read-tree, ls-files, readBlobs, hash-object -w --no-filters, update-index -z --index-info, write-tree, and commit-tree on a temp index while preserving push-conflict replay, relative --dir resolution, exec/symlink modes, caller git identity env, and regression tests.

Attention (contract):
Export files are hashed with --no-filters so the source branch's .gitattributes never alters CRLF bytes, and opts.dir is resolved against process.cwd() before hashing inside the repo. Symlinks stage as 120000 and executable files as 100755.

Depends on:
- 01 Allow optional env override in gitBufferWithInput (`git-exec-env`)

[groups/pages-plumbing.md](groups/pages-plumbing.md)