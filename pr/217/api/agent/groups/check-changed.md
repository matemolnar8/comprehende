Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 818e31a91156cc43fc01b73dd487a58c2ef4c2eb` and `git rev-parse --verify 3bbedd145be445a476be1aa3d5f07b4695ffdfb8` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb 3bbedd145be445a476be1aa3d5f07b4695ffdfb8 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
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

Review concern 01 of 01: Three steps in check:changed (`check-changed`)

The what:

`scripts/check-changed.ts` runs three steps every time: format and lint on the changed files, a type check of the whole project, and the related tests. `AGENTS.md` names it as the first proof.

Attention (tradeoff):
Tests for a changed non-code file are found by text. `git grep` searches all code for the file path and for each nested directory above it, and `vp test related` adds the tests that import a hit, such as a path helper. A one-word directory such as `docs` is not searched: it matches code everywhere and ran all 94 test files. A test that builds the path in another way does not run here; CI still runs the full suite.

Hunk refs for this concern:
- AGENTS.md
- scripts/check-changed.ts