Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 636e1c670bfedc1adeff5127431427f8bfdaf908` and `git rev-parse --verify dc2d91fc445eba3020d3af9190b546b1e59c6365` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 636e1c670bfedc1adeff5127431427f8bfdaf908 dc2d91fc445eba3020d3af9190b546b1e59c6365 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  636e1c670bfedc1adeff5127431427f8bfdaf908

head               dc2d91fc445eba3020d3af9190b546b1e59c6365

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 636e1c670bfedc1adeff5127431427f8bfdaf908 dc2d91fc445eba3020d3af9190b546b1e59c6365

Review concern 01 of 03: API revalidation and in-place group refresh (`revalidation-and-refresh`)

The what:

Adds cache: no-cache to JSON fetches and updates App Refresh to fetch review and open-group hunks atomically before committing so scroll and unsaved drafts stay intact.

Attention (contract):
In-app Refresh now awaits fetchHunks(nextKey) before committing when the selected group stays the same, keeping HunkView mounted and propagating refreshId through ReviewCtx instead of unmounting the group. Shared hunksSeqRef and loadSeqRef guard against stale overwrites, and failed hunk refreshes keep the open group mounted. Confirm keeping live serve's startup SHA pinning in src/server/http.ts unchanged matches expectations.

Hunk refs for this concern:
- src/ui/api.ts
- src/ui/App.tsx
- src/ui/lib/review-ctx.tsx
- src/ui/components/HunkView.tsx
- src/ui/PierreDiff.tsx