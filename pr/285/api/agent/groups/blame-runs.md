Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c0743b98623e30977ca9594aaffc918a803c2206` and `git rev-parse --verify 4a1d59d64650aa7d501b9881ea6002da4655fa37` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames c0743b98623e30977ca9594aaffc918a803c2206 4a1d59d64650aa7d501b9881ea6002da4655fa37 -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  c0743b98623e30977ca9594aaffc918a803c2206

head               4a1d59d64650aa7d501b9881ea6002da4655fa37

Named refs at pin: origin/main ... perf/blame-runs

Read the diff:

git diff --find-renames c0743b98623e30977ca9594aaffc918a803c2206 4a1d59d64650aa7d501b9881ea6002da4655fa37

Review concern 01 of 01: Blame payload as runs (`blame-runs`)

The what:

`blamePayload` groups the lines with `groupBlameRuns` and sends `{ runs, content }`. The Inspector reads both as they are and no longer groups or joins lines.

Attention (contract):
`ApiBlame.lines` is gone. A tab opened before an export is published again keeps the old script: it reads `payload.lines`, gets `undefined`, and throws when the user opens Blame. The new UI throws in the same way on old JSON. Decide if a reload is an acceptable fix.

Hunk refs for this concern:
- e2e/ui.spec.ts
- src/api/live.ts
- src/api/types.ts
- src/server/http.test.ts
- src/ui/components/Inspector.tsx