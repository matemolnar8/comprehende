Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 2d90517e0ff1c7c71c08c610c6c61d997102027b` and `git rev-parse --verify b679faee7f31736617db46cd022979deb11930cf` in this repository.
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

head               b679faee7f31736617db46cd022979deb11930cf

Named refs at pin: origin/main ... t3/eval-more-jobs

Read the diff:

git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b b679faee7f31736617db46cd022979deb11930cf

Commits:
- b679faee docs(eval): state the rate limit result as an observation
- 1bc016f7 Merge remote-tracking branch 'origin/main' into t3/eval-more-jobs
- 78c8f17c ci(eval): run 4 cases at once, for about 40% less runner time

Sources:
- pr PR #276
  https://github.com/matemolnar8/comprehende/pull/276

The title:

Run four eval cases at once in CI

The what (trivial):

The CI eval starts four cases at a time instead of two.

## Review concerns

### 01 Four eval jobs in CI (`jobs`)

The workflow passes `--jobs 4`, and the run-time notes give the new expected length and why more jobs are safe.

Attention (tradeoff):
Four cases call the model at the same time, so a rate limit would now lose more trials at once. Past local runs with 5 to 8 cases in parallel hit none. The runner has 4 cores and 16 GB, and nobody has measured it with four agents.

[groups/jobs.md](groups/jobs.md)