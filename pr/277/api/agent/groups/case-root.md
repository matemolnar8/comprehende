Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 2d90517e0ff1c7c71c08c610c6c61d997102027b` and `git rev-parse --verify b1ab6b7173c53b4b01bdaf9f66b904b1243b454c` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b b1ab6b7173c53b4b01bdaf9f66b904b1243b454c -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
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

Review concern 01 of 01: Case clones in /var/tmp (`case-root`)

The what:

`caseTmpRoot` picks the folder for each case clone, and `evalOneCase` uses it instead of `tmpdir()`.

Attention (tradeoff):
`/var/tmp` stays after a reboot, so clones kept with `--keep`, or left by a killed run, now use disk until someone deletes them. Before, a reboot cleared them on a machine where `/tmp` is a RAM disk.

Hunk refs for this concern:
- docs/eval.md
- scripts/eval/checkout.ts
- scripts/eval/run.ts