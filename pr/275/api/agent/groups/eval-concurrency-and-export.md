Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 2d90517e0ff1c7c71c08c610c6c61d997102027b` and `git rev-parse --verify 41b7ae6aa23fc500bba46d65cb8fbb9f7eae6d21` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b 41b7ae6aa23fc500bba46d65cb8fbb9f7eae6d21 -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  2d90517e0ff1c7c71c08c610c6c61d997102027b

head               41b7ae6aa23fc500bba46d65cb8fbb9f7eae6d21

Named refs at pin: origin/main ... perf/eval-cache-and-concurrency

Read the diff:

git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b 41b7ae6aa23fc500bba46d65cb8fbb9f7eae6d21

Review concern 02 of 02: Default --jobs 2 and overlap export with grading (`eval-concurrency-and-export`)

The what:

Changes default eval --jobs from 1 to 2, overlaps exportStaticSite with runRubricGrader while joining any concurrent artifact errors deterministically, and updates args tests and docs/eval.md.

Attention (tradeoff):
Defaulting --jobs to 2 halves wall-clock time on multi-case runs at 2x peak concurrent producer requests (callers can still pass --jobs 1), and exportTask now runs alongside gradeTask even if packet creation throws.

Hunk refs for this concern:
- scripts/eval/args.ts
- scripts/eval/args.test.ts
- scripts/eval/run.ts
- docs/eval.md