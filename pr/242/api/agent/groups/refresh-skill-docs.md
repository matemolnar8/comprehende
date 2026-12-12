Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c3ec8612d0896862f04f0543ec82a3217a70d58b` and `git rev-parse --verify 987438a267921c5b21a58b2edb1eefc7ac6ac8e1` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames c3ec8612d0896862f04f0543ec82a3217a70d58b 987438a267921c5b21a58b2edb1eefc7ac6ac8e1 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  c3ec8612d0896862f04f0543ec82a3217a70d58b

head               987438a267921c5b21a58b2edb1eefc7ac6ac8e1

Named refs at pin: c3ec8612 ... HEAD

Read the diff:

git diff --find-renames c3ec8612d0896862f04f0543ec82a3217a70d58b 987438a267921c5b21a58b2edb1eefc7ac6ac8e1

Review concern 02 of 02: Chain hosted-export fetch and fix PowerShell and pin guidance (`refresh-skill-docs`)

The why:

Hosted refresh previously spent a separate turn copying `api/review.json`, PowerShell `$LASTEXITCODE` skipped refresh after `Copy-Item`, and `refresh.md` referenced a non-existent `resolved` field.

The what:

Updates `refresh.md` and `powershell.md` (and their synced `.agents` copies) to chain hosted-export fetch into step 1, gate PowerShell fetch+refresh on `$?`, point `pr-comment` pin updates at SKILL.md, and document inline delta and cut-output handling, with structural checks in `skill.test.ts`.

Hunk refs for this concern:
- skills-next/comprehende/references/refresh.md
- .agents/skills/comprehende/references/refresh.md
- skills-next/comprehende/references/powershell.md
- .agents/skills/comprehende/references/powershell.md
- scripts/eval/skill.test.ts