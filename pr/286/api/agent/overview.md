Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c0743b98623e30977ca9594aaffc918a803c2206` and `git rev-parse --verify e463cb9ad55b4da3520296f3c03de07a17e903db` in this repository.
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

base (merge-base)  c0743b98623e30977ca9594aaffc918a803c2206

head               e463cb9ad55b4da3520296f3c03de07a17e903db

Named refs at pin: c0743b98 ... perf/one-diff-per-range

Read the diff:

git diff --find-renames c0743b98623e30977ca9594aaffc918a803c2206 e463cb9ad55b4da3520296f3c03de07a17e903db

Commits:
- e463cb9a perf(git): read each range with one git diff

Sources:
- transcript Task for this change Use one git diff per range, fix two missing-file bugs, and state the costs.

The title:

Read each range with one git diff

The why:

The task says a range with a lockfile took [up to four git diffs](source:s1), and that two kinds of changed file went missing from the review.

The what (small):

`readDiff` reads a range with one `git diff` and turns each lockfile into a stub from the parsed output.

## Review concerns

### 01 One read for the range (`one-diff`)

`readDiffAt` runs one patch diff with no path filter, and `lockfileStub` keeps the line counts of a lockfile and drops its text. The name, status, and numstat reads go away, with the code that merged them.

Attention (tradeoff):
Node now receives and parses lockfile text that git left out before. A lockfile diff of 88 MB takes about 2.8 s and 850 MB of memory for `digest`, up from 1.1 s and 310 MB. The limit for this one read goes from 64 MB to 256 MB so that such a range still opens; decide if that memory use is acceptable.

[groups/one-diff.md](groups/one-diff.md)