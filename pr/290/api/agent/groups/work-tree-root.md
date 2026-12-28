Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify ad4082260b4943f7c725ad6b730951caff7ba9e2` and `git rev-parse --verify 8f01ee6f4b3663c6f8cedd6e90b7c4941246025f` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames ad4082260b4943f7c725ad6b730951caff7ba9e2 8f01ee6f4b3663c6f8cedd6e90b7c4941246025f -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  ad4082260b4943f7c725ad6b730951caff7ba9e2

head               8f01ee6f4b3663c6f8cedd6e90b7c4941246025f

Named refs at pin: ad4082260b4943f7c725ad6b730951caff7ba9e2 ... 8f01ee6f4b3663c6f8cedd6e90b7c4941246025f

Read the diff:

git diff --find-renames ad4082260b4943f7c725ad6b730951caff7ba9e2 8f01ee6f4b3663c6f8cedd6e90b7c4941246025f

Review concern 01 of 01: Run git from the root (`work-tree-root`)

The what:

`workTreeRoot` replaces `assertWorkTree` and returns the root. `run()` calls it once and passes the root to every command; `--data` and `--out` still resolve against the user's folder.

Attention (contract):
A repo with `core.worktree=../..` has a root that holds no `.git`. Before, `digest` run from the folder with `.git` worked; now git runs from the root and fails with "not a git repository". [PR #290](source:s1) accepts this. Decide whether you do too.

Hunk refs for this concern:
- src/cli/main.ts
- src/cli/subfolder.test.ts
- src/git/repo.test.ts
- src/git/repo.ts
- src/git/worktree.test.ts