Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 1dad2ceae2f3ce351248b43c3e032b52e2b02f6d` and `git rev-parse --verify ca35f7f2b9f07318f4db05da6d15ee62fb17c6bf` in this repository.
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

base (merge-base)  1dad2ceae2f3ce351248b43c3e032b52e2b02f6d

head               ca35f7f2b9f07318f4db05da6d15ee62fb17c6bf

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 1dad2ceae2f3ce351248b43c3e032b52e2b02f6d ca35f7f2b9f07318f4db05da6d15ee62fb17c6bf

Commits:
- ca35f7f2 0.17.0

The title:

Release 0.17.0

The what (small):

Bumps `package.json` to `0.17.0`, pins `npx comprehende@0.17.0` in synced skill files, and releases `skills-next/comprehende/` to `skills/comprehende/`.

## Review concerns

### 01 Version bump and skill CLI pin (`version-bump`)

Updates `package.json` from `0.16.0` to `0.17.0` and runs `pnpm sync:skill` so `skills-next/comprehende/SKILL.md` and `.agents/skills/comprehende/SKILL.md` pin `npx comprehende@0.17.0`.

[groups/version-bump.md](groups/version-bump.md)

### 02 Published skill bundle sync (`release-skill-bundle`)

Output of `pnpm release:skill` copying the already-reviewed `skills-next/comprehende/` tree and current `review.schema.json` onto `skills/comprehende/` for `npx skills add`; safe to skim since every file matches `skills-next/comprehende/` at head.

Depends on:
- 01 Version bump and skill CLI pin (`version-bump`)

[groups/release-skill-bundle.md](groups/release-skill-bundle.md)