Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 83108ffba0a5de51932e747fd42ce701235a5393` and `git rev-parse --verify 11ad320553faf05775a8c3ef2c6e5df88e91c717` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 83108ffba0a5de51932e747fd42ce701235a5393 11ad320553faf05775a8c3ef2c6e5df88e91c717 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  83108ffba0a5de51932e747fd42ce701235a5393

head               11ad320553faf05775a8c3ef2c6e5df88e91c717

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 83108ffba0a5de51932e747fd42ce701235a5393 11ad320553faf05775a8c3ef2c6e5df88e91c717

Review concern 03 of 03: Regenerated schema and skill guidance (`schema-and-skill-sync`)

The what:

Documents lowercase slug group ids in `SKILL.md` and syncs the regenerated `review.schema.json` across `src/schema/`, `skills-next/`, and `.agents/`.

Depends on:
- 01 Enforce lowercase slug group ids in schema (`schema-slug-contract`)

Hunk refs for this concern:
- skills-next/comprehende/SKILL.md
- .agents/skills/comprehende/SKILL.md
- src/schema/review.schema.json
- skills-next/comprehende/references/review.schema.json
- .agents/skills/comprehende/references/review.schema.json