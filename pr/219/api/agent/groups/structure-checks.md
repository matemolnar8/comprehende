Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 5c8d19b8fb10155bfae6dac665737e878ccfc0dd` and `git rev-parse --verify ee5199c470412323119171791e24d29b06cdcbc1` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 5c8d19b8fb10155bfae6dac665737e878ccfc0dd ee5199c470412323119171791e24d29b06cdcbc1 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  5c8d19b8fb10155bfae6dac665737e878ccfc0dd

head               ee5199c470412323119171791e24d29b06cdcbc1

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 5c8d19b8fb10155bfae6dac665737e878ccfc0dd ee5199c470412323119171791e24d29b06cdcbc1

Review concern 02 of 02: Skill structure checks (`structure-checks`)

The what:

`skillStructureErrors` checks step numbering and references, reference reachability, CLI calls (also short `show --hunk` spans), reference pins, schema limits, and the shared `SKILL_UPDATE_HINT` sentence; `check-skill-sync.ts` and a vitest run it.

Attention (tradeoff):
`SCHEMA_LIMITS` matches exact SKILL.md phrases such as `holds at most (\w+) questions?`. A rewording that drops a phrase fails with `SKILL.md no longer matches ...; update SCHEMA_LIMITS`, so whoever edits the skill also edits this table. The gain is that a number in the skill cannot drift from `QUESTIONS_MAX`, `NOTES_MAX`, or `FOCUS_MAX_LINES` unnoticed.

Depends on:
- 01 Named questions limit (`questions-max`)

Hunk refs for this concern:
- src/schema/cli-pin.ts
- scripts/install-local-skill.ts@5+5
- scripts/install-local-skill.ts@29+29
- src/schema/skill-structure.ts
- src/schema/skill-structure.test.ts
- scripts/check-skill-sync.ts
- src/schema/skill-sync.test.ts