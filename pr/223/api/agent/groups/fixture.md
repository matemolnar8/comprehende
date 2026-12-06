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

Review concern 01 of 04: Fixture shapes that broke the UI (`fixture`)

Part: Browser suite

The what:

The example repo gains resized PNGs, a Markdown guide with HTML and images, and a deleted file, and the mixed review groups them.

Hunk refs for this concern:
- src/test/example-repo.ts
- src/test/covering-document.ts
- scripts/build-fixture.ts
- scripts/fixture-smoke.ts
- src/review/refresh.test.ts
- CONTRIBUTING.md@58+58