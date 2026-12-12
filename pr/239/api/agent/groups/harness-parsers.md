Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c3ec8612d0896862f04f0543ec82a3217a70d58b` and `git rev-parse --verify 77c2d89610177df6b913eaed730486eb7bbdff30` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames c3ec8612d0896862f04f0543ec82a3217a70d58b 77c2d89610177df6b913eaed730486eb7bbdff30 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  c3ec8612d0896862f04f0543ec82a3217a70d58b

head               77c2d89610177df6b913eaed730486eb7bbdff30

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames c3ec8612d0896862f04f0543ec82a3217a70d58b 77c2d89610177df6b913eaed730486eb7bbdff30

Review concern 02 of 03: Muse, Claude Code, and Cursor telemetry capture (`harness-parsers`)

The what:

Wires command classification and failed validate output extraction into all three eval harness parsers while keeping `readOnly` grader runs and legacy results clean.

Attention (contract):
Muse `side_effect_intent` stream events omit bash arguments and results, so `musecode.ts` reads real `assistant_tool_calls_committed` and `tool_result_batch_committed` events from `muse export` instead. All three harnesses omit `commands` when no shell calls ran and omit `validateErrors` when empty.

Depends on:
- 01 Shell command classifier and clipping helpers (`telemetry-classifier`)

Hunk refs for this concern:
- scripts/eval/musecode.ts
- scripts/eval/musecode.test.ts
- scripts/eval/claudecode.ts
- scripts/eval/claudecode.test.ts
- scripts/eval/cursor.ts
- scripts/eval/cursor.test.ts