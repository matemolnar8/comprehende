Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 1b94aabd2089dbb006b1c2e88631b77bd0a51bba` and `git rev-parse --verify 902d0fa437e44aa2f5aff5dc5c76e036ce4d8060` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 1b94aabd2089dbb006b1c2e88631b77bd0a51bba 902d0fa437e44aa2f5aff5dc5c76e036ce4d8060 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  1b94aabd2089dbb006b1c2e88631b77bd0a51bba

head               902d0fa437e44aa2f5aff5dc5c76e036ce4d8060

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 1b94aabd2089dbb006b1c2e88631b77bd0a51bba 902d0fa437e44aa2f5aff5dc5c76e036ce4d8060

Review concern 04 of 05: Screenshot scenes and compare (`screenshots`)

Part: Screenshot tools

The what:

`ui:screenshots` switches its import to `@playwright/test`, gains `--scene` and `--compare`, accepts pnpm's `--`, and launches the browser before starting the server.

Hunk refs for this concern:
- scripts/ui-screenshots.ts
- CONTRIBUTING.md@72+72