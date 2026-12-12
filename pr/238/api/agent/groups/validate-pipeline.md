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

Review concern 04 of 04: Single-pass validate wiring (`validate-pipeline`)

The what:

Wires `cmdValidate` in `commands.ts` to combine schema, live-git, and draft-stub errors in one pass, and switches `cmdPregroup` to shared `draft.ts` sentinels.

Depends on:
- 01 Draft stub sentinels and rejection (`draft-stubs`)
- 02 Live hunk candidates for stale refs (`stale-candidates`)
- 03 JSON error positions and partial validate parse (`single-pass-parse`)

Hunk refs for this concern:
- src/cli/commands.ts
- src/cli/commands.test.ts