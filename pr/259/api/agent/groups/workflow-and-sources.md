Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 561e9174d277620878f834746e544acd575a0db5` and `git rev-parse --verify 02c695b6d6b30501ae993ba01415f8bec11cc450` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 561e9174d277620878f834746e544acd575a0db5 02c695b6d6b30501ae993ba01415f8bec11cc450 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  561e9174d277620878f834746e544acd575a0db5

head               02c695b6d6b30501ae993ba01415f8bec11cc450

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 561e9174d277620878f834746e544acd575a0db5 02c695b6d6b30501ae993ba01415f8bec11cc450

Review concern 01 of 02: Workflow untrusted-source and serve boundaries (`workflow-and-sources`)

The what:

Tightens the instruction boundary across all sources and diffs in `SKILL.md`, scopes Step 2 forge fetches (including a follow-up fetch for tickets named only by `git log` or [the request body](source:s3) printed [inside the same markers](source:s4)) and continuation reads inside per-run `$REVIEW_DIR` markers across POSIX and PowerShell, restricts Refresh URLs to user-named sites, and clarifies `serve`'s session-only `SIGINT`/`SIGTERM` lifecycle. The three `.agents/` copies are identical `pnpm sync:skill` outputs and safe to skip.

Hunk refs for this concern:
- skills-next/comprehende/SKILL.md
- skills-next/comprehende/references/powershell.md
- skills-next/comprehende/references/refresh.md
- .agents/skills/comprehende/SKILL.md
- .agents/skills/comprehende/references/powershell.md
- .agents/skills/comprehende/references/refresh.md