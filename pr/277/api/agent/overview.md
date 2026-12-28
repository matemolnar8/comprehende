Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 2d90517e0ff1c7c71c08c610c6c61d997102027b` and `git rev-parse --verify b1ab6b7173c53b4b01bdaf9f66b904b1243b454c` in this repository.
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

head               b1ab6b7173c53b4b01bdaf9f66b904b1243b454c

Named refs at pin: origin/main ... t3/eval-clones-off-tmpfs

Read the diff:

git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b b1ab6b7173c53b4b01bdaf9f66b904b1243b454c

Commits:
- b1ab6b71 docs(eval): say when git can hardlink a clone
- 69dc7fa2 docs(eval): say where kept clones are on every system
- c1cdcc6e Merge remote-tracking branch 'origin/main' into t3/eval-clones-off-tmpfs
- d0cef232 perf(eval): clone cases on disk, so parallel runs stop filling the RAM disk

Sources:
- pr PR #277
  https://github.com/matemolnar8/comprehende/pull/277

The title:

Clone eval cases on disk instead of in RAM

The what (small):

Eval case clones go to `/var/tmp` on Linux, so they no longer fill a `/tmp` that is a RAM disk.

## Review concerns

### 01 Case clones in /var/tmp (`case-root`)

`caseTmpRoot` picks the folder for each case clone, and `evalOneCase` uses it instead of `tmpdir()`.

Attention (tradeoff):
`/var/tmp` stays after a reboot, so clones kept with `--keep`, or left by a killed run, now use disk until someone deletes them. Before, a reboot cleared them on a machine where `/tmp` is a RAM disk.

[groups/case-root.md](groups/case-root.md)