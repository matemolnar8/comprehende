Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 2d90517e0ff1c7c71c08c610c6c61d997102027b` and `git rev-parse --verify b679faee7f31736617db46cd022979deb11930cf` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b b679faee7f31736617db46cd022979deb11930cf -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  2d90517e0ff1c7c71c08c610c6c61d997102027b

head               b679faee7f31736617db46cd022979deb11930cf

Named refs at pin: origin/main ... t3/eval-more-jobs

Read the diff:

git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b b679faee7f31736617db46cd022979deb11930cf

Review concern 01 of 01: Four eval jobs in CI (`jobs`)

The what:

The workflow passes `--jobs 4`, and the run-time notes give the new expected length and why more jobs are safe.

Attention (tradeoff):
Four cases call the model at the same time, so a rate limit would now lose more trials at once. Past local runs with 5 to 8 cases in parallel hit none. The runner has 4 cores and 16 GB, and nobody has measured it with four agents.

Hunk refs for this concern:
- .github/workflows/eval.yml
- docs/eval.md