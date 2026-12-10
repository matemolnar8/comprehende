Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 554b9773ddad97bd1678b6609f2af6ee3a1169a0` and `git rev-parse --verify 28a51c42063143edaabc5b4ab07066e250181bdf` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 554b9773ddad97bd1678b6609f2af6ee3a1169a0 28a51c42063143edaabc5b4ab07066e250181bdf -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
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

Review concern 01 of 02: Adopt pregroup --digest in skill (`pregroup-digest-workflow`)

The what:

The skill and PowerShell reference adopt pregroup --digest, skill.test.ts pins the workflow across both, and README.md documents the flag.

Attention (tradeoff):
The updated skill keeps the npx comprehende@0.15.0 pin while invoking pregroup --digest, which only exists on main. Leaving package.json at 0.15.0 and skills/comprehende/ untouched preserves manual releases, but running the .agents copy against published 0.15.0 fails with an unknown-flag error until the next release unless the caller overrides the executable with node dist/cli/main.js.

Hunk refs for this concern:
- skills-next/comprehende/SKILL.md
- skills-next/comprehende/references/powershell.md
- scripts/eval/skill.test.ts
- README.md