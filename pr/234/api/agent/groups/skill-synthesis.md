Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 1a4a81890b9c55ba084a633d80fd336325f0d95e` and `git rev-parse --verify 0d2ca2ec1093d1b0adcc985f3e72705dd5e5f009` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 1a4a81890b9c55ba084a633d80fd336325f0d95e 0d2ca2ec1093d1b0adcc985f3e72705dd5e5f009 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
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

Review concern 01 of 02: Single-pass skill synthesis and hooks (`skill-synthesis`)

Part: Skill synthesis

The why:

[PR #234](source:s1) cuts review generation time and token usage without losing review quality.

The what:

Updates `skills-next/comprehende/SKILL.md` for single-pass Steps 4-5 synthesis, 10-wide Step 3 batches, parallel Step 2 reads, and expanded `## Fields` hooks. Skip `.agents/skills/comprehende/SKILL.md`; its hunks are identical to the source skill.

Attention (tradeoff):
Dropping the visible Step 4 grouping rationale and Step 5 fact list speeds up every review run via single-pass synthesis. Without that forced pre-write inventory, models may miss subtle divergences or skip useful `focus` ranges; decide whether the relocated `## Fields` hooks and tightened Step 5 Done criteria preserve enough recall.

Hunk refs for this concern:
- .agents/skills/comprehende/SKILL.md
- skills-next/comprehende/SKILL.md