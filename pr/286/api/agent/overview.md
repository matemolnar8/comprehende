Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 2d90517e0ff1c7c71c08c610c6c61d997102027b` and `git rev-parse --verify e9cd22ef91fd9a327b101c04d2352e26f33cf63d` in this repository.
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

head               e9cd22ef91fd9a327b101c04d2352e26f33cf63d

Named refs at pin: origin/main ... perf/one-diff-per-range

Read the diff:

git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b e9cd22ef91fd9a327b101c04d2352e26f33cf63d

Commits:
- e9cd22ef fix(git): keep lockfile paths right when git config turns off diff prefixes
- 1a62ebca Merge remote-tracking branch 'origin/main' into perf/one-diff-per-range
- e463cb9a perf(git): read each range with one git diff

Sources:
- pr PR #286
  https://github.com/matemolnar8/comprehende/pull/286

The title:

Read each range with one git diff

The why:

When a lockfile changed, a review [could leave out other changed files](source:s1), and each command ran up to four `git diff` commands per range.

The what (small):

`readDiff` reads a range with one `git diff` and turns each lockfile into a stub from the parsed output.

## Review concerns

### 01 One read for the range (`one-diff`)

`readDiffAt` runs one patch diff with no path filter, and `lockfileStub` keeps the line counts of a lockfile and drops its text. The name, status, and numstat reads go away, with the code that merged them.

Attention (tradeoff):
Node now receives and parses lockfile text that git left out before. For an 88 MB lockfile diff, `digest` goes from 314 MB of memory to 850 MB. The limit for this one read is 256 MB, so a lockfile diff above that now fails, and below it the read uses up to 2 GB. Decide if that limit is right.

[groups/one-diff.md](groups/one-diff.md)