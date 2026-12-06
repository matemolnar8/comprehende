Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 818e31a91156cc43fc01b73dd487a58c2ef4c2eb` and `git rev-parse --verify e027bfb7769c117e25532e9f56fe1a51c8b1a4b9` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb e027bfb7769c117e25532e9f56fe1a51c8b1a4b9 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  818e31a91156cc43fc01b73dd487a58c2ef4c2eb

head               e027bfb7769c117e25532e9f56fe1a51c8b1a4b9

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb e027bfb7769c117e25532e9f56fe1a51c8b1a4b9

Review concern 01 of 01: Three steps in check:changed (`check-changed`)

The what:

`scripts/check-changed.ts` now runs format and lint, a project type check, and related tests; `AGENTS.md` tells agents to rely on it.

Attention (tradeoff):
A changed non-code file also adds its directory as a `git grep` needle, so a changed `docs/glossary.md` runs every test that contains the text `docs`. This catches tests that read a skill folder, at the cost of extra tests for files in broad folders. With no code and no matching test, `vp test related` prints "No changed files found" and exits 0.

Hunk refs for this concern:
- AGENTS.md
- scripts/check-changed.ts