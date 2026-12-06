Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 5c8d19b8fb10155bfae6dac665737e878ccfc0dd` and `git rev-parse --verify ee5199c470412323119171791e24d29b06cdcbc1` in this repository.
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

base (merge-base)  5c8d19b8fb10155bfae6dac665737e878ccfc0dd

head               ee5199c470412323119171791e24d29b06cdcbc1

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 5c8d19b8fb10155bfae6dac665737e878ccfc0dd ee5199c470412323119171791e24d29b06cdcbc1

Commits:
- ee5199c4 Skill checks: guard SKILL_UPDATE_HINT shared with install-local-skill
- 5c8d19b8 Merge pull request #226 from matemolnar8/t3/trim-tests
- db136ce8 Tests: restore four guards the trim dropped
- ff8bcb03 Skill checks: catch repeated step numbers and short show calls
- 307cd903 Cleanup: delete dead code that only tests kept alive
- 1fe0e681 Tests: drop tests that repeat the code, the types, or another test
- 47a37182 Skill: check step refs, reference links, CLI calls and limits
- addc63a8 Schema: name the questions limit QUESTIONS_MAX

Sources:
- transcript Agent reliability audit · Dec 6 Skill drift that only LLM reviewers caught
- commit Skill: check step refs, reference links, CLI calls and limits
  https://github.com/matemolnar8/comprehende/commit/47a37182
- commit Schema: name the questions limit QUESTIONS_MAX
  https://github.com/matemolnar8/comprehende/commit/addc63a8
- commit Skill checks: catch repeated step numbers and short show calls
  https://github.com/matemolnar8/comprehende/commit/ff8bcb03
- commit Skill checks: guard SKILL_UPDATE_HINT shared with install-local-skill
  https://github.com/matemolnar8/comprehende/commit/ee5199c4

The title:

Skill structure checks in vitest and check:skill

The why:

In [about 13 sessions](source:s1), only LLM reviewers caught skill drift: wrong step numbers, unlinked reference files, a removed command, and a limit that disagreed with the schema.

The what (medium):

A test and `pnpm check:skill` catch broken cross-references inside the skill and guard the update-hint sentence rewritten by `install-local-skill.ts`.

Things to check:
- The dropped prose test in `src/schema/skill-sync.test.ts` also asserted `skillPaths` locations directly; `SKILL_UPDATE_HINT` is now checked in `skillStructureErrors`, and the real-skill test loads through `skillPaths`.

## Review concerns

### 01 Named questions limit (`questions-max`)

`QUESTIONS_MAX` in `types.ts` replaces the literal `2` in the questions schema, its error, and its description.

[groups/questions-max.md](groups/questions-max.md)

### 02 Skill structure checks (`structure-checks`)

`skillStructureErrors` checks step numbering and references, reference reachability, CLI calls (also short `show --hunk` spans), reference pins, schema limits, and the shared `SKILL_UPDATE_HINT` sentence; `check-skill-sync.ts` and a vitest run it.

Attention (tradeoff):
`SCHEMA_LIMITS` matches exact SKILL.md phrases such as `holds at most (\w+) questions?`. A rewording that drops a phrase fails with `SKILL.md no longer matches ...; update SCHEMA_LIMITS`, so whoever edits the skill also edits this table. The gain is that a number in the skill cannot drift from `QUESTIONS_MAX`, `NOTES_MAX`, or `FOCUS_MAX_LINES` unnoticed.

Depends on:
- 01 Named questions limit (`questions-max`)

[groups/structure-checks.md](groups/structure-checks.md)