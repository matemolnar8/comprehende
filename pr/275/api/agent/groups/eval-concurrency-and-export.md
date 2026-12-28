Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c0743b98623e30977ca9594aaffc918a803c2206` and `git rev-parse --verify 8d257da5483d0bba0c5adbb331b684196bd41a1d` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames c0743b98623e30977ca9594aaffc918a803c2206 8d257da5483d0bba0c5adbb331b684196bd41a1d -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  c0743b98623e30977ca9594aaffc918a803c2206

head               8d257da5483d0bba0c5adbb331b684196bd41a1d

Named refs at pin: origin/main ... perf/eval-cache-and-concurrency

Read the diff:

git diff --find-renames c0743b98623e30977ca9594aaffc918a803c2206 8d257da5483d0bba0c5adbb331b684196bd41a1d

Review concern 02 of 02: Default --jobs 2 and overlap export with grading (`eval-concurrency-and-export`)

The what:

Changes default eval --jobs from 1 to 2 to match CI and halve default smoke/full run times, overlaps exportStaticSite with runRubricGrader in evalOneCase, and updates args tests and docs/eval.md.

Attention (tradeoff):
Defaulting --jobs to 2 halves wall-clock time on smoke and full eval runs but doubles peak concurrent producer requests; callers hitting tight provider rate limits can still pass --jobs 1.

Hunk refs for this concern:
- scripts/eval/args.ts
- scripts/eval/args.test.ts
- scripts/eval/run.ts
- docs/eval.md