Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c0743b98623e30977ca9594aaffc918a803c2206` and `git rev-parse --verify 6f8eebee511bfd3ea1230a5e95ae630ddf63ada9` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames c0743b98623e30977ca9594aaffc918a803c2206 6f8eebee511bfd3ea1230a5e95ae630ddf63ada9 -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  c0743b98623e30977ca9594aaffc918a803c2206

head               6f8eebee511bfd3ea1230a5e95ae630ddf63ada9

Named refs at pin: origin/main ... t3/tests-reuse-workers

Read the diff:

git diff --find-renames c0743b98623e30977ca9594aaffc918a803c2206 6f8eebee511bfd3ea1230a5e95ae630ddf63ada9

Review concern 01 of 01: Shared workers, and tests that clean up (`reuse`)

The what:

`isolate: false` turns on worker reuse. The two tests that relied on a fresh process now restore or avoid shared state.

Attention (tradeoff):
Test files in one worker now share globals and `process.env`. A test that does not put them back can fail another file, and only for some file orders. 25 full runs in random order passed.

Hunk refs for this concern:
- scripts/eval/graders.test.ts
- scripts/eval/graders.ts
- src/ui/lib/copy-text.test.ts
- vite.config.ts