Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify a9fe0b7d738b104942bf321b95cdafd48205851f` and `git rev-parse --verify 5bb85717f4f7a33c8234401452dbe267421fb714` in this repository.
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

base (merge-base)  a9fe0b7d738b104942bf321b95cdafd48205851f

head               5bb85717f4f7a33c8234401452dbe267421fb714

Named refs at pin: a9fe0b7d738b104942bf321b95cdafd48205851f ... 5bb85717f4f7a33c8234401452dbe267421fb714

Read the diff:

git diff --find-renames a9fe0b7d738b104942bf321b95cdafd48205851f 5bb85717f4f7a33c8234401452dbe267421fb714

Commits:
- 5bb85717 refactor(review): drop language-specific export scanning from pregroup facts
- 7d360019 Merge remote-tracking branch 'origin/main' into t3/experiment-review-speedups
- 140b9caf fix(review): address Bugbot findings in pregroup facts
- 0c71e56b feat(cli,skill): materialize batch files and emit exact Git facts in pregroup --digest

Sources:
- pr PR #263 Emits language-agnostic Git facts and materialized batch files in `pregroup --digest`, keeping LLM execution inside the coding agent.
  https://github.com/matemolnar8/comprehende/pull/263

The title:

Materialize batch files and emit exact Git facts in pregroup --digest

The why:

Coding agents reviewing diffs spend extra turns and `git diff` spawns running `show --batch` and re-checking mechanical Git facts like identical synced copies, reordered JSON schemas, and lockfile totals.

The what (medium):

Adds deterministic, language-agnostic Git facts and materialized batch files to `pregroup --digest` so the skill reads patches with harness-native file tools and skips redundant checks.

## Review concerns

### 01 Compute exact language-agnostic Git facts (`git-facts`)

Adds `readFacts` and `formatFacts` to compute bounded, universal Git verification facts (lockfile-inclusive totals, non-empty byte-identical same-basename head copies, and merge-base semantic JSON diffs) in one batched blob read.

[groups/git-facts.md](groups/git-facts.md)

### 02 Wire facts and batch files into pregroup --digest (`pregroup-digest-and-batches`)

Replaces `formatPregroupDigest` with `buildPregroupDigest` (placing `# Batch files` ahead of `# Facts`) and updates `cmdPregroup` to materialize `<data-stem>.batches/batch-*.diff` on multi-batch diffs while updating CLI help, README, and tests.

Attention (risk):
`cmdPregroup` removes `<data-stem>.batches` recursively (`rm(..., { recursive: true, force: true })`) whenever `--digest` runs, both before writing new batch files and when switching an existing `--data` path to inline output. Confirm that reserving the sibling `<data-stem>.batches` directory beside `--data` is safe.

Depends on:
- 01 Compute exact language-agnostic Git facts (`git-facts`)

[groups/pregroup-digest-and-batches.md](groups/pregroup-digest-and-batches.md)

### 03 Read batch files and trust Facts in skill (`skill-read-batches-and-facts`)

Updates steps 2 and 3 of `SKILL.md` to trust `# Facts` and read materialized `# Batch files` with the harness file reader (falling back to `show --batch`), while keeping export caller `git grep` in the skill. `.agents/skills/comprehende/SKILL.md` is byte-identical to `skills-next/comprehende/SKILL.md` and safe to skip.

Depends on:
- 02 Wire facts and batch files into pregroup --digest (`pregroup-digest-and-batches`)

[groups/skill-read-batches-and-facts.md](groups/skill-read-batches-and-facts.md)