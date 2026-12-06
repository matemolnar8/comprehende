Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 818e31a91156cc43fc01b73dd487a58c2ef4c2eb` and `git rev-parse --verify 3bbedd145be445a476be1aa3d5f07b4695ffdfb8` in this repository.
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

base (merge-base)  818e31a91156cc43fc01b73dd487a58c2ef4c2eb

head               3bbedd145be445a476be1aa3d5f07b4695ffdfb8

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb 3bbedd145be445a476be1aa3d5f07b4695ffdfb8

Commits:
- 3bbedd14 Tooling: check:changed searches parent directories and keeps renamed paths
- cc0e02c6 Tooling: check:changed catches deletions, path-helper reads and quoted paths
- e027bfb7 Tooling: check:changed type-checks the project and runs related tests

Sources:
- commit Tooling: check:changed type-checks the project and runs related tests
- commit Tooling: check:changed catches deletions, path-helper reads and quoted paths
- commit Tooling: check:changed searches parent directories and keeps renamed paths

The title:

check:changed type-checks the project and runs related tests

The what (small):

`pnpm check:changed` now type-checks the whole project and runs the tests related to the changed files, so a changed export can no longer break an unchanged caller unseen.

## Review concerns

### 01 Three steps in check:changed (`check-changed`)

`scripts/check-changed.ts` runs three steps every time: format and lint on the changed files, a type check of the whole project, and the related tests. `AGENTS.md` names it as the first proof.

Attention (tradeoff):
Tests for a changed non-code file are found by text. `git grep` searches all code for the file path and for each nested directory above it, and `vp test related` adds the tests that import a hit, such as a path helper. A one-word directory such as `docs` is not searched: it matches code everywhere and ran all 94 test files. A test that builds the path in another way does not run here; CI still runs the full suite.

[groups/check-changed.md](groups/check-changed.md)