Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify ad4082260b4943f7c725ad6b730951caff7ba9e2` and `git rev-parse --verify f32c16e96d27feee96e43bd7fc95d4263cc8efc5` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames ad4082260b4943f7c725ad6b730951caff7ba9e2 f32c16e96d27feee96e43bd7fc95d4263cc8efc5 -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  ad4082260b4943f7c725ad6b730951caff7ba9e2

head               f32c16e96d27feee96e43bd7fc95d4263cc8efc5

Named refs at pin: origin/main ... perf/skip-previous-scans

Read the diff:

git diff --find-renames ad4082260b4943f7c725ad6b730951caff7ba9e2 f32c16e96d27feee96e43bd7fc95d4263cc8efc5

Review concern 01 of 01: Read of the previous range (`previous-read`)

The what:

Both callers of `readDiff` for the previous range pass `{ moved: false, generated: false }`. The read of the current range in `cmdRefresh` keeps the defaults, which run both scans.

Attention (tradeoff):
On the previous diff, `moved` and `generated` are now always unset, and the `DiffFile` type does not say so. Code that later reads them there gets no error and sees no moved or generated lines. [PR #291](source:s1) accepts this and asks a later feature to turn the scans back on.

Hunk refs for this concern:
- src/api/live.ts
- src/cli/commands.ts