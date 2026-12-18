Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify b6bc4888b126195644695ecc945b8eb6c6da06ed` and `git rev-parse --verify c9d7f504bcb69146f321d57f669823ba34e81c77` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames b6bc4888b126195644695ecc945b8eb6c6da06ed c9d7f504bcb69146f321d57f669823ba34e81c77 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  b6bc4888b126195644695ecc945b8eb6c6da06ed

head               c9d7f504bcb69146f321d57f669823ba34e81c77

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames b6bc4888b126195644695ecc945b8eb6c6da06ed c9d7f504bcb69146f321d57f669823ba34e81c77

Review concern 01 of 01: Clarify pr-comment rule in skill (`pr-comment-rule`)

The what:

Updates `SKILL.md` so `pr-comment` covers review and conversation comments, omits pins when resolved or outdated, and aligns Step 5 and `lookFor`. `.agents/skills/comprehende/SKILL.md` is the identical synced copy and can be skipped after reading `skills-next/comprehende/SKILL.md`.

Hunk refs for this concern:
- skills-next/comprehende/SKILL.md
- .agents/skills/comprehende/SKILL.md