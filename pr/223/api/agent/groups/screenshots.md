Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 818e31a91156cc43fc01b73dd487a58c2ef4c2eb` and `git rev-parse --verify 3ef88cde6630166a8011456cf183a54ed968a1b3` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb 3ef88cde6630166a8011456cf183a54ed968a1b3 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  818e31a91156cc43fc01b73dd487a58c2ef4c2eb

head               3ef88cde6630166a8011456cf183a54ed968a1b3

Named refs at pin: origin/main ... origin/t3/add-ui-browser-tests-fixtures

Read the diff:

git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb 3ef88cde6630166a8011456cf183a54ed968a1b3

Review concern 03 of 04: Screenshot scenes and compare (`screenshots`)

Part: Screenshot tools

The what:

`ui:screenshots` gains `--scene` and `--compare`, accepts pnpm's `--`, and launches the browser before it starts the server.

Hunk refs for this concern:
- scripts/ui-screenshots.ts
- CONTRIBUTING.md@72+72