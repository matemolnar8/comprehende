Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 818e31a91156cc43fc01b73dd487a58c2ef4c2eb` and `git rev-parse --verify 9a9a452700d56a0379756ed175d80d33aa6dae54` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb 9a9a452700d56a0379756ed175d80d33aa6dae54 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  818e31a91156cc43fc01b73dd487a58c2ef4c2eb

head               9a9a452700d56a0379756ed175d80d33aa6dae54

Named refs at pin: origin/main ... origin/t3/cli-reject-repeated-flags

Read the diff:

git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb 9a9a452700d56a0379756ed175d80d33aa6dae54

Review concern 02 of 02: Skill wording: one --hunk per show (`skill-wording`)

The what:

Step 3 of `SKILL.md` and step 3 of `references/refresh.md` drop the first-wins sentence and say several `show` commands per shell call, one `--hunk` each. Read the `skills-next` copies; the `.agents` copies are the `pnpm sync:skill` output and repeat them.

Depends on:
- 01 Repeated flag is an error (`parser`)

Hunk refs for this concern:
- skills-next/comprehende/SKILL.md
- skills-next/comprehende/references/refresh.md
- .agents/skills/comprehende/SKILL.md
- .agents/skills/comprehende/references/refresh.md