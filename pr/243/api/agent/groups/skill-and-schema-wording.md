Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c3ec8612d0896862f04f0543ec82a3217a70d58b` and `git rev-parse --verify a4c415f3568b81862501cc59ddde7317c0bf1148` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames c3ec8612d0896862f04f0543ec82a3217a70d58b a4c415f3568b81862501cc59ddde7317c0bf1148 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  c3ec8612d0896862f04f0543ec82a3217a70d58b

head               a4c415f3568b81862501cc59ddde7317c0bf1148

Named refs at pin: c3ec8612 ... HEAD

Read the diff:

git diff --find-renames c3ec8612d0896862f04f0543ec82a3217a70d58b a4c415f3568b81862501cc59ddde7317c0bf1148

Review concern 02 of 02: Update skill, example, and schema descriptions for automatic source attachment (`skill-and-schema-wording`)

The why:

Skill and schema text still told agents to list every cited id again on each group.

The what:

Updates `SKILL.md`, `references/example.md`, and `src/schema/review.ts` (plus regenerated `review.schema.json` and synced `.agents` copies) to state that inline citations in a group's prose attach sources automatically while `group.sources` holds only uncited ids.

Hunk refs for this concern:
- src/schema/review.ts
- src/schema/review.schema.json
- skills-next/comprehende/SKILL.md
- .agents/skills/comprehende/SKILL.md
- skills-next/comprehende/references/example.md
- .agents/skills/comprehende/references/example.md
- skills-next/comprehende/references/review.schema.json
- .agents/skills/comprehende/references/review.schema.json