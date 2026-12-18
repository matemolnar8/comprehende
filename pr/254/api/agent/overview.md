Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify b6bc4888b126195644695ecc945b8eb6c6da06ed` and `git rev-parse --verify c9d7f504bcb69146f321d57f669823ba34e81c77` in this repository.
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

base (merge-base)  b6bc4888b126195644695ecc945b8eb6c6da06ed

head               c9d7f504bcb69146f321d57f669823ba34e81c77

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames b6bc4888b126195644695ecc945b8eb6c6da06ed c9d7f504bcb69146f321d57f669823ba34e81c77

Commits:
- b6bc4888 Merge pull request #253 from matemolnar8/t3/resize-group-files-section
- 37000eb2 feat(ui): allow resizing files section in group context column
- c9d7f504 fix(skill): include conversation and resolved PR comments in pr-comment rule

The title:

Include conversation and resolved PR comments in pr-comment rule

The what (trivial):

Clarifies the skill's `pr-comment` rule so conversation and resolved PR comments stay recorded as sources without line pins.

## Review concerns

### 01 Clarify pr-comment rule in skill (`pr-comment-rule`)

Updates `SKILL.md` so `pr-comment` covers review and conversation comments, omits pins when resolved or outdated, and aligns Step 5 and `lookFor`. `.agents/skills/comprehende/SKILL.md` is the identical synced copy and can be skipped after reading `skills-next/comprehende/SKILL.md`.

[groups/pr-comment-rule.md](groups/pr-comment-rule.md)