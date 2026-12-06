Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 83108ffba0a5de51932e747fd42ce701235a5393` and `git rev-parse --verify 45e1ffb0c8d69a290c139003e4dae83f824285fd` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 83108ffba0a5de51932e747fd42ce701235a5393 45e1ffb0c8d69a290c139003e4dae83f824285fd -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  83108ffba0a5de51932e747fd42ce701235a5393

head               45e1ffb0c8d69a290c139003e4dae83f824285fd

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 83108ffba0a5de51932e747fd42ce701235a5393 45e1ffb0c8d69a290c139003e4dae83f824285fd

Review concern 03 of 03: Update skill and README for batched show calls (`skill-and-docs`)

The what:

Updates step 3 of `SKILL.md` and `references/refresh.md` (plus synced `.agents/` copies) and `README.md` to pass repeated `--hunk`/`--file` flags in one `show` call.

Depends on:
- 02 Render multiple show targets with per-file diff cache (`show-command-execution`)

Hunk refs for this concern:
- README.md
- skills-next/comprehende/SKILL.md
- .agents/skills/comprehende/SKILL.md
- skills-next/comprehende/references/refresh.md
- .agents/skills/comprehende/references/refresh.md