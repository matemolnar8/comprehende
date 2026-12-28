Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 2d90517e0ff1c7c71c08c610c6c61d997102027b` and `git rev-parse --verify 4ffd824a4d1189eb5b144b4deb4f1a6d51b50544` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b 4ffd824a4d1189eb5b144b4deb4f1a6d51b50544 -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  2d90517e0ff1c7c71c08c610c6c61d997102027b

head               4ffd824a4d1189eb5b144b4deb4f1a6d51b50544

Named refs at pin: origin/main ... 4ffd824a4d1189eb5b144b4deb4f1a6d51b50544

Read the diff:

git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b 4ffd824a4d1189eb5b144b4deb4f1a6d51b50544

Review concern 01 of 01: Early read of the previous diff (`early-previous-diff`)

The what:

`readPreviousDiff` now holds the one git read of the previous range. `serve` calls it once after the URL, and the page's own request joins the same read.

Attention (tradeoff):
`serve` reads the previous diff even when nobody opens the page, and a `SIGTERM` during the read waits for git to finish. The gain comes once per `serve`, for refreshed reviews. Decide if that gain is worth the extra code.

Hunk refs for this concern:
- src/api/live.ts
- src/cli/commands.test.ts
- src/cli/main.ts