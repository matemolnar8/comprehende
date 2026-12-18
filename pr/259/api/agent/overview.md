Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 561e9174d277620878f834746e544acd575a0db5` and `git rev-parse --verify 02c695b6d6b30501ae993ba01415f8bec11cc450` in this repository.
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

base (merge-base)  561e9174d277620878f834746e544acd575a0db5

head               02c695b6d6b30501ae993ba01415f8bec11cc450

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 561e9174d277620878f834746e544acd575a0db5 02c695b6d6b30501ae993ba01415f8bec11cc450

Commits:
- 02c695b6 fix(skill): cover body-named tickets and markers in Step 2 follow-up
- 3b077e8f fix(skill): tighten untrusted-source and local-write guardrails for Snyk W011/W013

Sources:
- ticket #258 Snyk flagged W011 (forge content exposure in Step 2) and W013 (theme.json write and background local server).
  https://github.com/matemolnar8/comprehende/issues/258
- pr PR #259 Mitigates W011/W013 in skills-next without removing core features, bumping package.json, or releasing skills/.
  https://github.com/matemolnar8/comprehende/pull/259
- pr-comment cursor[bot] on PR #259
  https://github.com/matemolnar8/comprehende/pull/259#discussion_r4981464025
- pr-comment cursor[bot] on PR #259
  https://github.com/matemolnar8/comprehende/pull/259#discussion_r4981464036

The title:

Tighten untrusted-source and local-write guardrails for Snyk W011/W013

The why:

[#258](source:s1) reports two medium Snyk warnings on Skills.sh: W011 (indirect prompt injection from forge bodies/comments) and W013 (local `~/.comprehende/theme.json` writes and background `serve`).

The what (small):

Hardens untrusted-source boundaries across the review workflow and adds confirmation guardrails for out-of-repo theme writes in `skills-next/comprehende/` (synced to `.agents/skills/comprehende/`).

Things to check:
- [PR #259](source:s2) keeps `skills/comprehende/` untouched (manual `pnpm release:skill` step); run `pnpm release:skill` when ready for Skills.sh to re-scan the published copy.
- [PR #259](source:s2) notes that reading PR bodies/comments (W011) and serving the local `127.0.0.1` UI or optional `~/.comprehende/theme.json` (W013) stay intact as core features.

## Review concerns

### 01 Workflow untrusted-source and serve boundaries (`workflow-and-sources`)

Tightens the instruction boundary across all sources and diffs in `SKILL.md`, scopes Step 2 forge fetches (including a follow-up fetch for tickets named only by `git log` or [the request body](source:s3) printed [inside the same markers](source:s4)) and continuation reads inside per-run `$REVIEW_DIR` markers across POSIX and PowerShell, restricts Refresh URLs to user-named sites, and clarifies `serve`'s session-only `SIGINT`/`SIGTERM` lifecycle. The three `.agents/` copies are identical `pnpm sync:skill` outputs and safe to skip.

[groups/workflow-and-sources.md](groups/workflow-and-sources.md)

### 02 Theme write confirmation guardrails (`theme-guardrails`)

Clarifies that theme files are plain CSS-colour JSON in `.comprehende/theme.json` by default and requires confirmation before writing outside the repo (`~/.comprehende/theme.json`) or overwriting an existing file when not already requested. The `.agents/` copy is an identical `pnpm sync:skill` output and safe to skip.

[groups/theme-guardrails.md](groups/theme-guardrails.md)