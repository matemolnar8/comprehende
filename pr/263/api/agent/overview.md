Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 561e9174d277620878f834746e544acd575a0db5` and `git rev-parse --verify 0c71e56b882bd9994a7969ed6d05b143444ca45a` in this repository.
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

head               0c71e56b882bd9994a7969ed6d05b143444ca45a

Named refs at pin: 561e9174d277620878f834746e544acd575a0db5 ... 0c71e56b882bd9994a7969ed6d05b143444ca45a

Read the diff:

git diff --find-renames 561e9174d277620878f834746e544acd575a0db5 0c71e56b882bd9994a7969ed6d05b143444ca45a

Commits:
- 0c71e56b feat(cli,skill): materialize batch files and emit exact Git facts in pregroup --digest

Sources:
- pr PR #263 Emits exact universal Git facts and materialized batch files in `pregroup --digest`, keeping LLM execution inside the coding agent.
  https://github.com/matemolnar8/comprehende/pull/263

The title:

Materialize batch files and emit exact Git facts in pregroup --digest

The why:

Coding agents reviewing diffs spend extra turns and `git diff` spawns running `show --batch` and re-checking mechanical Git facts like identical synced copies, reordered JSON schemas, lockfile totals, and export callers.

The what (medium):

Adds deterministic universal Git facts and materialized batch files to `pregroup --digest` so the skill reads patches with harness-native file tools and skips redundant checks.

## Review concerns

### 01 Compute exact universal Git facts (`git-facts`)

Adds `readFacts` and `formatFacts` to compute bounded, universal Git verification facts in one batched blob read and one repo-wide `git grep`.

Attention (contract):
`readFacts` caps export grep targets at 24 symbols (`MAX_GREP_SYMBOLS`) and total output at 4,000 characters (`MAX_FACTS_CHARS`), placing `unchecked exports` and `checked exports with no outside callers` first so the agent knows which symbols still need manual `git grep`. Confirm whether the 24-symbol and 4,000-character caps fit typical large diffs.

[groups/git-facts.md](groups/git-facts.md)

### 02 Wire facts and batch files into pregroup --digest (`pregroup-digest-and-batches`)

Replaces `formatPregroupDigest` with `buildPregroupDigest` (placing `# Batch files` ahead of `# Facts`) and updates `cmdPregroup` to materialize `<data-stem>.batches/batch-*.diff` on multi-batch diffs while updating CLI help, README, and tests.

Attention (risk):
`cmdPregroup` removes `<data-stem>.batches` recursively (`rm(..., { recursive: true, force: true })`) whenever `--digest` runs, both before writing new batch files and when switching an existing `--data` path to inline output. Confirm that reserving the sibling `<data-stem>.batches` directory beside `--data` is safe.

Depends on:
- 01 Compute exact universal Git facts (`git-facts`)

[groups/pregroup-digest-and-batches.md](groups/pregroup-digest-and-batches.md)

### 03 Read batch files and trust Facts in skill (`skill-read-batches-and-facts`)

Updates steps 2 and 3 of `SKILL.md` to trust `# Facts`, read materialized `# Batch files` with the harness file reader (falling back to `show --batch`), and grep only symbols not answered by `# Facts`. `.agents/skills/comprehende/SKILL.md` is byte-identical to `skills-next/comprehende/SKILL.md` and safe to skip.

Depends on:
- 02 Wire facts and batch files into pregroup --digest (`pregroup-digest-and-batches`)

[groups/skill-read-batches-and-facts.md](groups/skill-read-batches-and-facts.md)