Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c3ec8612d0896862f04f0543ec82a3217a70d58b` and `git rev-parse --verify d6cd23834e2e480d5cc6fcd0c444d8d5182f2499` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames c3ec8612d0896862f04f0543ec82a3217a70d58b d6cd23834e2e480d5cc6fcd0c444d8d5182f2499 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  c3ec8612d0896862f04f0543ec82a3217a70d58b

head               d6cd23834e2e480d5cc6fcd0c444d8d5182f2499

Named refs at pin: c3ec8612 ... HEAD

Read the diff:

git diff --find-renames c3ec8612d0896862f04f0543ec82a3217a70d58b d6cd23834e2e480d5cc6fcd0c444d8d5182f2499

Review concern 02 of 02: Update refresh.md for inline deltas and pr-comment pin rule (`refresh-skill-docs`)

The why:

`refresh.md` needed inline-delta guidance and previously referenced a non-existent `resolved` field on pins.

The what:

Updates `refresh.md` (and its synced `.agents` copy) to document `read: inline`, `# End of delta`, cut-output recovery, and `SKILL.md`'s `pr-comment` pin rule while leaving hosted-export copying separate, with structural assertions in `skill.test.ts`.

Hunk refs for this concern:
- skills-next/comprehende/references/refresh.md
- .agents/skills/comprehende/references/refresh.md
- scripts/eval/skill.test.ts