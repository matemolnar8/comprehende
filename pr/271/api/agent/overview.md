Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c0743b98623e30977ca9594aaffc918a803c2206` and `git rev-parse --verify 78528b92c820494d0604f717acae2b1fe1789a4e` in this repository.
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

base (merge-base)  c0743b98623e30977ca9594aaffc918a803c2206

head               78528b92c820494d0604f717acae2b1fe1789a4e

Named refs at pin: origin/main ... perf/playwright-e2e-speedup

Read the diff:

git diff --find-renames c0743b98623e30977ca9594aaffc918a803c2206 78528b92c820494d0604f717acae2b1fe1789a4e

Commits:
- 78528b92 perf(e2e): skip fresh rebuild, batch fuzz invariants, and trim hotspot test overhead

The title:

Speed up Playwright E2E setup, fuzz walks, and UI hotspots

The why:

Playwright E2E tests accounted for 34.5 minutes of agent wait in the last two weeks (69.97s per run).

The what (small):

Skips fresh dist/ rebuilds in Playwright globalSetup, shares the fixture repo with static-export fuzzing, batches fuzz DOM invariants, and trims heavy UI test setups.

## Review concerns

### 01 Skip fresh rebuilds and share fixture paths (`global-setup-and-helpers`)

Skips pnpm build in globalSetup when dist/ outputs are newer than src/ and build configs, and exports UI_TEST_REPO and UI_TEST_DATA so specs can reuse the prepared fixture repo.

[groups/global-setup-and-helpers.md](groups/global-setup-and-helpers.md)

### 02 Batch fuzz RPCs and lighten UI test hotspots (`fuzz-and-ui-hotspots`)

Combines 5 per-step fuzz browser RPCs into one page.evaluate(), reuses fixtureRepo() for the exported-site fuzz test, replaces 19 extra diff clones in the sidebar resize test with binary stubs, and uses fill() for bulk comment bodies.

Depends on:
- 01 Skip fresh rebuilds and share fixture paths (`global-setup-and-helpers`)

[groups/fuzz-and-ui-hotspots.md](groups/fuzz-and-ui-hotspots.md)