Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 2d90517e0ff1c7c71c08c610c6c61d997102027b` and `git rev-parse --verify cc3eb9727c6e315a9824e8d53b9a83397334e135` in this repository.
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

head               cc3eb9727c6e315a9824e8d53b9a83397334e135

Named refs at pin: origin/main ... cc3eb9727c6e315a9824e8d53b9a83397334e135

Read the diff:

git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b cc3eb9727c6e315a9824e8d53b9a83397334e135

Commits:
- cc3eb972 perf(serve): show what changed since the last review 55 to 85 ms sooner

Sources:
- pr PR #292
  https://github.com/matemolnar8/comprehende/pull/292

The title:

Show what changed since the last review 55 to 85 ms sooner

The why:

After a refresh, the "What changed" page waited for a git diff that [started only when the page asked for it](source:s1).

The what (small):

`serve` starts the git diff of the previous range right after it prints and opens the URL.

## Review concerns

### 01 Early read of the previous diff (`warm-previous-diff`)

For a refreshed review, `serve` calls `renderResource` once before it waits for shutdown. The page's own request joins the same `readDiff` read. A new test covers a previous commit that is gone.

Attention (tradeoff):
The early call also builds the full review payload and drops it, so [the page's own request starts 25 to 32 ms later](source:s1), and a `SIGTERM` during the read waits for git. The page still shows sooner in the PR's measurements. Decide if a one-time gain per `serve` is worth the extra work.

[groups/warm-previous-diff.md](groups/warm-previous-diff.md)