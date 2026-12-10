Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 5d2c74b87775463860b4bd2104279b088ca03be7` and `git rev-parse --verify 60391bddb3cef81d6f98ffefd6cab0bd9e568a5c` in this repository.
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

base (merge-base)  5d2c74b87775463860b4bd2104279b088ca03be7

head               60391bddb3cef81d6f98ffefd6cab0bd9e568a5c

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 5d2c74b87775463860b4bd2104279b088ca03be7 60391bddb3cef81d6f98ffefd6cab0bd9e568a5c

Commits:
- 60391bdd 0.16.0

Sources:
- pr PR #236 Release notes for 0.16.0 covering CLI, UI, and skill updates.
  https://github.com/matemolnar8/comprehende/pull/236

The title:

Release 0.16.0

The why:

Publishes [0.16.0](source:s1) to npm with faster PR review generation, faster CLI and static exports, and the updated skill.

The what (small):

Bumps the package to 0.16.0, pins the CLI version in skill files, and releases the updated skill bundle.

Things to check:
- [PR #236](source:s1) lists CLI and UI release notes for 0.16.0, while these hunks change only `package.json` and skill files; those code changes are already on `main` and this release commit only bumps the version and releases the skill bundle.

## Review concerns

### 01 Bump version and pin CLI (`version-bump`)

Bumps `package.json` to `0.16.0` and pins `npx comprehende@0.16.0` in `skills-next/comprehende/SKILL.md`. Skip `.agents/skills/comprehende/SKILL.md`, which repeats the exact same pin edits.

[groups/version-bump.md](groups/version-bump.md)

### 02 Release updated skill bundle (`released-skill`)

Copies `skills-next/comprehende/` into `skills/comprehende/` for `0.16.0`, bringing in `pregroup --digest`, parallel `show`, single-pass write, and stricter schema rules. Safe to skip because every file matches `skills-next/comprehende/` and `src/schema/review.schema.json` verbatim at head.

Depends on:
- 01 Bump version and pin CLI (`version-bump`)

[groups/released-skill.md](groups/released-skill.md)