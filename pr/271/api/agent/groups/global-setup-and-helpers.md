Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c0743b98623e30977ca9594aaffc918a803c2206` and `git rev-parse --verify 78528b92c820494d0604f717acae2b1fe1789a4e` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames c0743b98623e30977ca9594aaffc918a803c2206 78528b92c820494d0604f717acae2b1fe1789a4e -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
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

Review concern 01 of 02: Skip fresh rebuilds and share fixture paths (`global-setup-and-helpers`)

The what:

Skips pnpm build in globalSetup when dist/ outputs are newer than src/ and build configs, and exports UI_TEST_REPO and UI_TEST_DATA so specs can reuse the prepared fixture repo.

Hunk refs for this concern:
- e2e/global-setup.ts
- e2e/helpers.ts