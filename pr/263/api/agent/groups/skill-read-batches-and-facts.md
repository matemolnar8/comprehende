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

Review concern 03 of 03: Read batch files and trust Facts in skill (`skill-read-batches-and-facts`)

The what:

Updates steps 2 and 3 of `SKILL.md` to trust `# Facts` and read materialized `# Batch files` with the harness file reader (falling back to `show --batch`), while keeping export caller `git grep` in the skill. `.agents/skills/comprehende/SKILL.md` is byte-identical to `skills-next/comprehende/SKILL.md` and safe to skip.

Depends on:
- 02 Wire facts and batch files into pregroup --digest (`pregroup-digest-and-batches`)

Hunk refs for this concern:
- skills-next/comprehende/SKILL.md
- .agents/skills/comprehende/SKILL.md