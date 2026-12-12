Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c3ec8612d0896862f04f0543ec82a3217a70d58b` and `git rev-parse --verify 77c2d89610177df6b913eaed730486eb7bbdff30` in this repository.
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

base (merge-base)  c3ec8612d0896862f04f0543ec82a3217a70d58b

head               77c2d89610177df6b913eaed730486eb7bbdff30

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames c3ec8612d0896862f04f0543ec82a3217a70d58b 77c2d89610177df6b913eaed730486eb7bbdff30

Commits:
- 77c2d896 Treat omitted validateErrors as 0 in compare when commands telemetry is present
- 771d47e6 Address PR-1 review findings: parse real muse export tool events, simplify telemetry.ts, fix cursor/compare
- ea5ccc5f Eval: add command telemetry and validate error capture

Sources:
- pr PR #239
  https://github.com/matemolnar8/comprehende/pull/239

The title:

Add eval shell-command telemetry and validate-retry error tracking

The why:

[PR #239](source:s1) exposes per-command counts and validate-retry diagnostics that total tool counts previously hid, enabling measurement of whether skill and CLI changes cut turns and retries.

The what (medium):

Classifies eval producer shell calls before detail clipping, captures failed in-session validate outputs across Muse, Claude Code, and Cursor, and surfaces the metrics in eval summaries, reports, and compare.

## Review concerns

### 01 Shell command classifier and clipping helpers (`telemetry-classifier`)

Splits unclipped detail lookup from 200-char clipping in `headless.ts` and adds `telemetry.ts` to strip POSIX heredocs, classify shell commands, and cap validate errors.

[groups/telemetry-classifier.md](groups/telemetry-classifier.md)

### 02 Muse, Claude Code, and Cursor telemetry capture (`harness-parsers`)

Wires command classification and failed validate output extraction into all three eval harness parsers while keeping `readOnly` grader runs and legacy results clean.

Attention (contract):
Muse `side_effect_intent` stream events omit bash arguments and results, so `musecode.ts` reads real `assistant_tool_calls_committed` and `tool_result_batch_committed` events from `muse export` instead. All three harnesses omit `commands` when no shell calls ran and omit `validateErrors` when empty.

Depends on:
- 01 Shell command classifier and clipping helpers (`telemetry-classifier`)

[groups/harness-parsers.md](groups/harness-parsers.md)

### 03 Summary, HTML report, and eval:compare output (`reporting-and-compare`)

Surfaces per-command counts and validate failure summaries in `result.ts`, `report.ts`, and `compare.ts` while remaining backwards-compatible with legacy runs.

Depends on:
- 01 Shell command classifier and clipping helpers (`telemetry-classifier`)
- 02 Muse, Claude Code, and Cursor telemetry capture (`harness-parsers`)

[groups/reporting-and-compare.md](groups/reporting-and-compare.md)