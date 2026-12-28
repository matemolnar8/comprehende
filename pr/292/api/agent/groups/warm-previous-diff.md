Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 2d90517e0ff1c7c71c08c610c6c61d997102027b` and `git rev-parse --verify cc3eb9727c6e315a9824e8d53b9a83397334e135` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b cc3eb9727c6e315a9824e8d53b9a83397334e135 -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  2d90517e0ff1c7c71c08c610c6c61d997102027b

head               cc3eb9727c6e315a9824e8d53b9a83397334e135

Named refs at pin: origin/main ... cc3eb9727c6e315a9824e8d53b9a83397334e135

Read the diff:

git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b cc3eb9727c6e315a9824e8d53b9a83397334e135

Review concern 01 of 01: Early read of the previous diff (`warm-previous-diff`)

The what:

For a refreshed review, `serve` calls `renderResource` once before it waits for shutdown. The page's own request joins the same `readDiff` read. A new test covers a previous commit that is gone.

Attention (tradeoff):
The early call also builds the full review payload and drops it, so [the page's own request starts 25 to 32 ms later](source:s1), and a `SIGTERM` during the read waits for git. The page still shows sooner in the PR's measurements. Decide if a one-time gain per `serve` is worth the extra work.

Hunk refs for this concern:
- src/cli/commands.test.ts
- src/cli/main.ts