Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 554b9773ddad97bd1678b6609f2af6ee3a1169a0` and `git rev-parse --verify 28a51c42063143edaabc5b4ab07066e250181bdf` in this repository.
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

base (merge-base)  554b9773ddad97bd1678b6609f2af6ee3a1169a0

head               28a51c42063143edaabc5b4ab07066e250181bdf

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 554b9773ddad97bd1678b6609f2af6ee3a1169a0 28a51c42063143edaabc5b4ab07066e250181bdf

Commits:
- 28a51c42 Address R1 review findings: Step 2 truncation recovery, STE Step 3 wording, and skill test guards
- 513d6a4a perf(skill): use pregroup --digest in Step 2 and skip Step 3 batches when inline

Sources:
- pr PR #235
  https://github.com/matemolnar8/comprehende/pull/235

The title:

perf(skill): use pregroup --digest in Step 2 and skip Step 3 batches when inline

The why:

[PR #235](source:s1) eliminates one CLI diff pass on every PR and removes Step 3 on single-batch PRs.

The what (small):

Switches the skill workflow to pregroup --digest and skips Step 3 when inline.

Things to check:
- [PR #235](source:s1) notes that --digest is not in published comprehende@0.15.0: cut a CLI release with pnpm sync:skill and pnpm release:skill before shipping to npx skills add users, and pass node dist/cli/main.js when running .agents locally until then.

## Review concerns

### 01 Adopt pregroup --digest in skill (`pregroup-digest-workflow`)

The skill and PowerShell reference adopt pregroup --digest, skill.test.ts pins the workflow across both, and README.md documents the flag.

Attention (tradeoff):
The updated skill keeps the npx comprehende@0.15.0 pin while invoking pregroup --digest, which only exists on main. Leaving package.json at 0.15.0 and skills/comprehende/ untouched preserves manual releases, but running the .agents copy against published 0.15.0 fails with an unknown-flag error until the next release unless the caller overrides the executable with node dist/cli/main.js.

[groups/pregroup-digest-workflow.md](groups/pregroup-digest-workflow.md)

### 02 Synced .agents skill copies (`synced-skill-copies`)

Safe to skip: these generated copies mirror the edits in skills-next/comprehende/SKILL.md and references/powershell.md identically.

Depends on:
- 01 Adopt pregroup --digest in skill (`pregroup-digest-workflow`)

[groups/synced-skill-copies.md](groups/synced-skill-copies.md)