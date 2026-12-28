Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify ad4082260b4943f7c725ad6b730951caff7ba9e2` and `git rev-parse --verify 8f01ee6f4b3663c6f8cedd6e90b7c4941246025f` in this repository.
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

base (merge-base)  ad4082260b4943f7c725ad6b730951caff7ba9e2

head               8f01ee6f4b3663c6f8cedd6e90b7c4941246025f

Named refs at pin: ad4082260b4943f7c725ad6b730951caff7ba9e2 ... 8f01ee6f4b3663c6f8cedd6e90b7c4941246025f

Read the diff:

git diff --find-renames ad4082260b4943f7c725ad6b730951caff7ba9e2 8f01ee6f4b3663c6f8cedd6e90b7c4941246025f

Commits:
- 8f01ee6f fix(git): stop showing wrong or missing data when run from a subfolder

Sources:
- pr PR #290 Git reads path arguments relative to the folder it runs in, so use the root.
  https://github.com/matemolnar8/comprehende/pull/290

The title:

Stop showing wrong or missing data when run from a subfolder

The why:

[PR #290](source:s1) says a run from a subfolder can show the blame of another file or drop files from the review, with no warning.

The what (small):

Every command now runs git from the root of the work tree, not from the folder the user is in.

Things to check:
- [PR #290](source:s1) says the change is not tested on Windows. `workTreeRoot` expects `\n` line ends from git, and every command depends on it.

## Review concerns

### 01 Run git from the root (`work-tree-root`)

`workTreeRoot` replaces `assertWorkTree` and returns the root. `run()` calls it once and passes the root to every command; `--data` and `--out` still resolve against the user's folder.

Attention (contract):
A repo with `core.worktree=../..` has a root that holds no `.git`. Before, `digest` run from the folder with `.git` worked; now git runs from the root and fails with "not a git repository". [PR #290](source:s1) accepts this. Decide whether you do too.

[groups/work-tree-root.md](groups/work-tree-root.md)