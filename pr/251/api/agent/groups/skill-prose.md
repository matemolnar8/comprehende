Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 48139876b4b575d08688c0b0eb621d124ffc153a` and `git rev-parse --verify e19d671fe9e68aa7e7ee892a6a9ad159d40eecec` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 48139876b4b575d08688c0b0eb621d124ffc153a e19d671fe9e68aa7e7ee892a6a9ad159d40eecec -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  48139876b4b575d08688c0b0eb621d124ffc153a

head               e19d671fe9e68aa7e7ee892a6a9ad159d40eecec

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 48139876b4b575d08688c0b0eb621d124ffc153a e19d671fe9e68aa7e7ee892a6a9ad159d40eecec

Review concern 01 of 11: Halved skill and reference prose (`skill-prose`)

Part: skill

The what:

Compresses SKILL.md by 56.9% in words (49.8% in bytes) and all five hand-written skill docs by 58.9% in words (50.3% in bytes) while keeping soft length guides, explicit pr-comment pinning, old-vs-new lookFor checks, and all six attention triggers.

Attention (tradeoff):
Keeping soft usual word guides instead of hard caps and retaining explicit pr-comment, lookFor, and attention rules avoids the -19 pp must regression seen in an earlier tighter draft. In 14-case graded evals against main, this version reaches 13/14 pass (vs 12/14), 44/52 must (vs 43/52), and 1/71 mustNot (vs 3/71).

Hunk refs for this concern:
- skills-next/comprehende/SKILL.md
- skills-next/comprehende/references/example.md
- skills-next/comprehende/references/powershell.md
- skills-next/comprehende/references/refresh.md
- skills-next/comprehende/references/theme.md