Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 2d90517e0ff1c7c71c08c610c6c61d997102027b` and `git rev-parse --verify 6fb6048a7ae0aa9316cf468a933967047d63fd72` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b 6fb6048a7ae0aa9316cf468a933967047d63fd72 -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  2d90517e0ff1c7c71c08c610c6c61d997102027b

head               6fb6048a7ae0aa9316cf468a933967047d63fd72

Named refs at pin: origin/main ... perf/playwright-e2e-speedup

Read the diff:

git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b 6fb6048a7ae0aa9316cf468a933967047d63fd72

Review concern 01 of 02: Skip fresh rebuilds and share fixture paths (`global-setup-and-helpers`)

The what:

Skips pnpm build in globalSetup when dist/ outputs and HTML assets are newer than sources and configs (excluding src/node_modules), exports UI_TEST_REPO and UI_TEST_DATA via fixtureRepo(), and updates CONTRIBUTING.md.

Hunk refs for this concern:
- e2e/global-setup.ts
- e2e/helpers.ts
- CONTRIBUTING.md