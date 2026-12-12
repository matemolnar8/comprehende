Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 453d1572d9d1d4369ff0c7db059e443e71451fd1` and `git rev-parse --verify 5257d65cb26a71a018925dd97377b58f7ad0945d` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 453d1572d9d1d4369ff0c7db059e443e71451fd1 5257d65cb26a71a018925dd97377b58f7ad0945d -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: https://github.com/matemolnar8/comprehende.git

base (merge-base)  453d1572d9d1d4369ff0c7db059e443e71451fd1

head               5257d65cb26a71a018925dd97377b58f7ad0945d

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 453d1572d9d1d4369ff0c7db059e443e71451fd1 5257d65cb26a71a018925dd97377b58f7ad0945d

Review concern 05 of 08: Pre-commit schema guard, lint, and repo hygiene (`hooks-and-lint`)

Part: Hooks and hygiene

The what:

Makes pre-commit catch stale `review.schema.json` on `src/schema/` edits, locks down Oxlint rules and repo-hygiene tests, and tightens the CI npm version check.

Hunk refs for this concern:
- .vite-hooks/pre-commit
- scripts/check-skill-sync.ts
- src/schema/skill-sync.ts
- src/schema/skill-sync.test.ts
- src/schema/skill-structure.ts
- src/schema/skill-structure.test.ts
- scripts/repo-hygiene.test.ts
- vite.config.ts
- .github/workflows/ci.yml
- .cursor/install.sh