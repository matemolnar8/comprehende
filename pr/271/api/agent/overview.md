Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 2d90517e0ff1c7c71c08c610c6c61d997102027b` and `git rev-parse --verify 6fb6048a7ae0aa9316cf468a933967047d63fd72` in this repository.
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

base (merge-base)  2d90517e0ff1c7c71c08c610c6c61d997102027b

head               6fb6048a7ae0aa9316cf468a933967047d63fd72

Named refs at pin: origin/main ... perf/playwright-e2e-speedup

Read the diff:

git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b 6fb6048a7ae0aa9316cf468a933967047d63fd72

Commits:
- 6fb6048a fix(e2e): preserve keyboard shortcut test, type ApiHunks stub, and skip src/node_modules
- de54d0df refactor(e2e): include directory mtimes in build freshness check
- b0a8a8ac Merge remote-tracking branch 'origin/main' into perf/playwright-e2e-speedup
- 78528b92 perf(e2e): skip fresh rebuild, batch fuzz invariants, and trim hotspot test overhead

The title:

Speed up Playwright E2E setup, fuzz walks, and UI hotspots

The why:

Playwright E2E tests accounted for 34.5 minutes of recent agent wait time.

The what (small):

Skips fresh dist/ rebuilds in Playwright globalSetup, shares the fixture repo with static-export fuzzing, batches fuzz DOM invariants, and trims heavy UI test setups.

## Review concerns

### 01 Skip fresh rebuilds and share fixture paths (`global-setup-and-helpers`)

Skips pnpm build in globalSetup when dist/ outputs and HTML assets are newer than sources and configs (excluding src/node_modules), exports UI_TEST_REPO and UI_TEST_DATA via fixtureRepo(), and updates CONTRIBUTING.md.

[groups/global-setup-and-helpers.md](groups/global-setup-and-helpers.md)

### 02 Batch fuzz RPCs and lighten UI test hotspots (`fuzz-and-ui-hotspots`)

Combines 5 per-step fuzz browser RPCs into one try/catch page.evaluate(), reuses fixtureRepo() for exported-site fuzzing, types the 19 sidebar-resize stubs as header-only ApiHunks, and uses fill() for bulk comments while keeping keyboard.type for m-shortcut suppression.

Depends on:
- 01 Skip fresh rebuilds and share fixture paths (`global-setup-and-helpers`)

[groups/fuzz-and-ui-hotspots.md](groups/fuzz-and-ui-hotspots.md)