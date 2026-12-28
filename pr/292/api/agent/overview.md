Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 2d90517e0ff1c7c71c08c610c6c61d997102027b` and `git rev-parse --verify 4ffd824a4d1189eb5b144b4deb4f1a6d51b50544` in this repository.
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

head               4ffd824a4d1189eb5b144b4deb4f1a6d51b50544

Named refs at pin: origin/main ... 4ffd824a4d1189eb5b144b4deb4f1a6d51b50544

Read the diff:

git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b 4ffd824a4d1189eb5b144b4deb4f1a6d51b50544

Commits:
- 4ffd824a perf(serve): start only the git read early, and take stop signals first
- cc3eb972 perf(serve): show what changed since the last review 55 to 85 ms sooner

Sources:
- pr PR #292
  https://github.com/matemolnar8/comprehende/pull/292

The title:

Show what changed since the last review 75 to 110 ms sooner

The why:

After a refresh, the "What changed" page waited for a git diff that [started only when the page asked for it](source:s1).

The what (small):

`serve` starts the git diff of the previous range right after it prints and opens the URL.

## Review concerns

### 01 Early read of the previous diff (`early-previous-diff`)

`readPreviousDiff` now holds the one git read of the previous range. `serve` calls it once after the URL, and the page's own request joins the same read.

Attention (tradeoff):
`serve` reads the previous diff even when nobody opens the page, and a `SIGTERM` during the read waits for git to finish. The gain comes once per `serve`, for refreshed reviews. Decide if that gain is worth the extra code.

[groups/early-previous-diff.md](groups/early-previous-diff.md)