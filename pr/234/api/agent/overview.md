Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 1a4a81890b9c55ba084a633d80fd336325f0d95e` and `git rev-parse --verify 0d2ca2ec1093d1b0adcc985f3e72705dd5e5f009` in this repository.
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

base (merge-base)  1a4a81890b9c55ba084a633d80fd336325f0d95e

head               0d2ca2ec1093d1b0adcc985f3e72705dd5e5f009

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 1a4a81890b9c55ba084a633d80fd336325f0d95e 0d2ca2ec1093d1b0adcc985f3e72705dd5e5f009

Commits:
- 0d2ca2ec test(cli): isolate concurrent git shim logs per invocation in commands.test.ts
- 0dcd88ed perf(skill): single-pass review synthesis, 10-wide batch waves, and zero-deliberation grep

Sources:
- pr PR #234 Cuts review time 53.5% via single-pass synthesis and parallel reads.
  https://github.com/matemolnar8/comprehende/pull/234
- commit 0d2ca2ec

The title:

perf(skill): single-pass review synthesis, 10-wide batch waves, and zero-deliberation grep

The what (small):

Speeds up comprehende skill synthesis with single-pass JSON generation and wider parallel reads, and isolates concurrent git shim logs in CLI tests.

Things to check:
- [PR #234](source:s1) says Step 2 stays on `pregroup` plus `digest` stacked on `#232`, but `skills-next/comprehende/SKILL.md` at head uses `pregroup --digest` on `main` after rebase.
- [PR #234](source:s1) says only `skills-next/comprehende/SKILL.md` and its synced copy changed. Head also includes [0d2ca2ec](source:s2), which rewrites `withGitLog` in `src/cli/commands.test.ts` with no mention in the PR description.

## Review concerns

### 01 Single-pass skill synthesis and hooks (`skill-synthesis`)

Updates `skills-next/comprehende/SKILL.md` for single-pass Steps 4-5 synthesis, 10-wide Step 3 batches, parallel Step 2 reads, and expanded `## Fields` hooks. Skip `.agents/skills/comprehende/SKILL.md`; its hunks are identical to the source skill.

Attention (tradeoff):
Dropping the visible Step 4 grouping rationale and Step 5 fact list speeds up every review run via single-pass synthesis. Without that forced pre-write inventory, models may miss subtle divergences or skip useful `focus` ranges; decide whether the relocated `## Fields` hooks and tightened Step 5 Done criteria preserve enough recall.

[groups/skill-synthesis.md](groups/skill-synthesis.md)

### 02 Per-invocation git shim logs (`git-shim-logs`)

Changes `withGitLog` in `src/cli/commands.test.ts` to write each git shim invocation to its own `mktemp` file under `logs/` instead of appending to one `git.log`. Removes `parseGitLog`, reads `logs/` sorted by filename, and recreates `logs/` in `clear()` so parallel `git` calls cannot interleave writes.

[groups/git-shim-logs.md](groups/git-shim-logs.md)