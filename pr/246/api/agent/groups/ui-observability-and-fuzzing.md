Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify a7b80ed677805cf1f4023d3912ffc69abafadda1` and `git rev-parse --verify c9676662baec904879fec754e58dc5e088949c64` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames a7b80ed677805cf1f4023d3912ffc69abafadda1 c9676662baec904879fec754e58dc5e088949c64 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  a7b80ed677805cf1f4023d3912ffc69abafadda1

head               c9676662baec904879fec754e58dc5e088949c64

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames a7b80ed677805cf1f4023d3912ffc69abafadda1 c9676662baec904879fec754e58dc5e088949c64

Review concern 08 of 08: UI error logging, fuzzing, and snapshot refresh (`ui-observability-and-fuzzing`)

Part: PBT and UI fuzzing

The what:

Logs HTTP 5xx errors in `serve`, fails Playwright and screenshot runs on browser or API errors, adds a 900px overflow test and seeded state-machine UI fuzzer, and adds a Linux snapshot-refresh workflow.

Hunk refs for this concern:
- src/server/http.ts
- e2e/helpers.ts
- e2e/ui.spec.ts
- e2e/screenshots.spec.ts
- e2e/fuzz.spec.ts
- scripts/ui-screenshots.ts
- .github/workflows/update-ui-snapshots.yml