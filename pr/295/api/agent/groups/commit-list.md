Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 49e3edb4757802e93cfa1e155f386e054669b675` and `git rev-parse --verify db9c266b6d11d4a3e9ce0532bfd1a4eee07f8757` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames 49e3edb4757802e93cfa1e155f386e054669b675 db9c266b6d11d4a3e9ce0532bfd1a4eee07f8757 -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  49e3edb4757802e93cfa1e155f386e054669b675

head               db9c266b6d11d4a3e9ce0532bfd1a4eee07f8757

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 49e3edb4757802e93cfa1e155f386e054669b675 db9c266b6d11d4a3e9ce0532bfd1a4eee07f8757

Review concern 02 of 02: Commits of the change only (`commit-list`)

The what:

`listCommits` uses `base..head` instead of `base...head`, so a commit that only the base has no longer shows in the prompt or in `review.json`.

Hunk refs for this concern:
- src/git/log.ts