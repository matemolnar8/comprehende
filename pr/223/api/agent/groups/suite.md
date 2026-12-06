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

Review concern 02 of 04: Browser suite and CI job (`suite`)

Part: Browser suite

The what:

`scripts/ui-browser/run.ts` serves the fixture with a project theme and runs 12 tests per engine; the new `ui` CI job runs it and `publish` waits for it.

Attention (tradeoff):
`publish` now needs both `check` and `ui`, so a release from `main` waits for Chromium and WebKit. A flaky browser test blocks the npm publish until a rerun passes. The gain is that a UI regression the suite catches cannot ship.

Depends on:
- 01 Fixture shapes that broke the UI (`fixture`)

Hunk refs for this concern:
- scripts/ui-browser/run.ts
- scripts/ui-browser/tsconfig.json
- package.json
- .github/workflows/ci.yml
- src/test/png.ts
- src/test/png.test.ts
- AGENTS.md
- CONTRIBUTING.md@72+72