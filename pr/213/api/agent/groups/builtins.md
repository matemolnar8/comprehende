Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 0aa040e088a1cb7acd617af8c1c3a9f3784d196a` and `git rev-parse --verify dc07a887509c201fee7f08cc665e13f2efaa2999` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 0aa040e088a1cb7acd617af8c1c3a9f3784d196a dc07a887509c201fee7f08cc665e13f2efaa2999 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  0aa040e088a1cb7acd617af8c1c3a9f3784d196a

head               dc07a887509c201fee7f08cc665e13f2efaa2999

Named refs at pin: 0aa040e088a1cb7acd617af8c1c3a9f3784d196a ... dc07a887509c201fee7f08cc665e13f2efaa2999

Read the diff:

git diff --find-renames 0aa040e088a1cb7acd617af8c1c3a9f3784d196a dc07a887509c201fee7f08cc665e13f2efaa2999

Review concern 02 of 02: Scripts use import.meta builtins (`builtins`)

Part: Node builtins

The what:

Six scripts gate their run on `import.meta.main`, and four build the package root from `import.meta.dirname`.

Hunk refs for this concern:
- scripts/build-fixture.ts
- scripts/eval/add-case.ts
- scripts/eval/run.ts
- scripts/fixture-smoke.ts
- scripts/pack-smoke.ts
- scripts/pages-review.ts@1+1
- scripts/pages-review.ts@743+741
- scripts/ui-screenshots.ts