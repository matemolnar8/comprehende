Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 2d90517e0ff1c7c71c08c610c6c61d997102027b` and `git rev-parse --verify e9cd22ef91fd9a327b101c04d2352e26f33cf63d` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b e9cd22ef91fd9a327b101c04d2352e26f33cf63d -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  2d90517e0ff1c7c71c08c610c6c61d997102027b

head               e9cd22ef91fd9a327b101c04d2352e26f33cf63d

Named refs at pin: origin/main ... perf/one-diff-per-range

Read the diff:

git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b e9cd22ef91fd9a327b101c04d2352e26f33cf63d

Review concern 01 of 01: One read for the range (`one-diff`)

The what:

`readDiffAt` runs one patch diff with no path filter, and `lockfileStub` keeps the line counts of a lockfile and drops its text. The name, status, and numstat reads go away, with the code that merged them.

Attention (tradeoff):
Node now receives and parses lockfile text that git left out before. For an 88 MB lockfile diff, `digest` goes from 314 MB of memory to 850 MB. The limit for this one read is 256 MB, so a lockfile diff above that now fails, and below it the read uses up to 2 GB. Decide if that limit is right.

Hunk refs for this concern:
- src/git/diff.ts
- src/git/exec.ts
- src/git/diff.test.ts
- src/cli/commands.test.ts
- src/git/name-status.test.ts
- src/git/quote-diff.pbt.test.ts