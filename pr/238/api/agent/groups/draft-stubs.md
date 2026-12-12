Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c3ec8612d0896862f04f0543ec82a3217a70d58b` and `git rev-parse --verify e0f2cb8441bf499a78f5616bb6c83abd709d2dda` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames c3ec8612d0896862f04f0543ec82a3217a70d58b e0f2cb8441bf499a78f5616bb6c83abd709d2dda -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  c3ec8612d0896862f04f0543ec82a3217a70d58b

head               e0f2cb8441bf499a78f5616bb6c83abd709d2dda

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames c3ec8612d0896862f04f0543ec82a3217a70d58b e0f2cb8441bf499a78f5616bb6c83abd709d2dda

Review concern 01 of 04: Draft stub sentinels and rejection (`draft-stubs`)

The what:

Centralizes generated draft sentinel strings in `draft.ts` and rejects unfilled stub prose or empty group summaries during `validate` while leaving `serve` and `export` draft-compatible.

Attention (contract):
`cmdValidate` now rejects freshly generated `review`, `pregroup`, and `refresh` drafts until their placeholder `title`, `summary`, `group.summary`, and `Draft:` `why` templates are replaced, while `loadDocument`, `serve`, and `export` still accept them. Exact template regexes derived from `DRAFT_PREGROUP_WHY.mirror` and `draftUpdateWhy` avoid rejecting legitimate quoted titles such as `Draft: Support SSO login`.

Hunk refs for this concern:
- src/review/draft.ts
- src/review/draft.test.ts
- src/review/skeleton.ts
- src/review/skeleton.test.ts
- src/review/refresh.ts
- src/review/refresh.test.ts
- scripts/pack-smoke.ts