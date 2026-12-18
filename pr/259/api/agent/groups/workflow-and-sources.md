Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 561e9174d277620878f834746e544acd575a0db5` and `git rev-parse --verify 3b077e8f446edc000808498fb9786c5c520e78fb` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 561e9174d277620878f834746e544acd575a0db5 3b077e8f446edc000808498fb9786c5c520e78fb -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  561e9174d277620878f834746e544acd575a0db5

head               3b077e8f446edc000808498fb9786c5c520e78fb

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 561e9174d277620878f834746e544acd575a0db5 3b077e8f446edc000808498fb9786c5c520e78fb

Review concern 01 of 02: Workflow untrusted-source and serve boundaries (`workflow-and-sources`)

The what:

Tightens the instruction boundary across all sources and diffs in `SKILL.md`, scopes Step 2 forge fetches and continuation reads inside per-run `$REVIEW_DIR` markers across POSIX and PowerShell, restricts Refresh URLs to user-named sites, and clarifies `serve`'s session-only `SIGINT`/`SIGTERM` lifecycle. The three `.agents/` copies are identical `pnpm sync:skill` outputs and safe to skip.

Hunk refs for this concern:
- skills-next/comprehende/SKILL.md
- skills-next/comprehende/references/powershell.md
- skills-next/comprehende/references/refresh.md
- .agents/skills/comprehende/SKILL.md
- .agents/skills/comprehende/references/powershell.md
- .agents/skills/comprehende/references/refresh.md