Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c0743b98623e30977ca9594aaffc918a803c2206` and `git rev-parse --verify e463cb9ad55b4da3520296f3c03de07a17e903db` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames c0743b98623e30977ca9594aaffc918a803c2206 e463cb9ad55b4da3520296f3c03de07a17e903db -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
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

Review concern 01 of 01: One read for the range (`one-diff`)

The what:

`readDiffAt` runs one patch diff with no path filter, and `lockfileStub` keeps the line counts of a lockfile and drops its text. The name, status, and numstat reads go away, with the code that merged them.

Attention (tradeoff):
Node now receives and parses lockfile text that git left out before. A lockfile diff of 88 MB takes about 2.8 s and 850 MB of memory for `digest`, up from 1.1 s and 310 MB. The limit for this one read goes from 64 MB to 256 MB so that such a range still opens; decide if that memory use is acceptable.

Hunk refs for this concern:
- src/git/diff.ts
- src/git/exec.ts
- src/git/diff.test.ts
- src/cli/commands.test.ts
- src/git/name-status.test.ts
- src/git/quote-diff.pbt.test.ts