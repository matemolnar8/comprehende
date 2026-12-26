Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify a9fe0b7d738b104942bf321b95cdafd48205851f` and `git rev-parse --verify 5bb85717f4f7a33c8234401452dbe267421fb714` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames a9fe0b7d738b104942bf321b95cdafd48205851f 5bb85717f4f7a33c8234401452dbe267421fb714 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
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

Review concern 02 of 03: Wire facts and batch files into pregroup --digest (`pregroup-digest-and-batches`)

The what:

Replaces `formatPregroupDigest` with `buildPregroupDigest` (placing `# Batch files` ahead of `# Facts`) and updates `cmdPregroup` to materialize `<data-stem>.batches/batch-*.diff` on multi-batch diffs while updating CLI help, README, and tests.

Attention (risk):
`cmdPregroup` removes `<data-stem>.batches` recursively (`rm(..., { recursive: true, force: true })`) whenever `--digest` runs, both before writing new batch files and when switching an existing `--data` path to inline output. Confirm that reserving the sibling `<data-stem>.batches` directory beside `--data` is safe.

Depends on:
- 01 Compute exact language-agnostic Git facts (`git-facts`)

Hunk refs for this concern:
- src/review/batch.ts
- src/review/batch.test.ts
- src/review/batch.pbt.test.ts
- src/cli/commands.ts
- src/cli/commands.test.ts
- src/cli/args.ts
- README.md