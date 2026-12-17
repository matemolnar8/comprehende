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

Named refs at pin: origin/main ... origin/t3/halve-skill-code-length

Read the diff:

git diff --find-renames 48139876b4b575d08688c0b0eb621d124ffc153a e19d671fe9e68aa7e7ee892a6a9ad159d40eecec

Review concern 01 of 13: Tighten skill and reference prose (`skill-docs`)

Part: Skill prose

The what:

Compresses `SKILL.md` (4,749 to 2,047 words) and its four reference guides under `skills-next/comprehende/` by 58.9% in words while retaining workflow steps, grouping rules, and field contracts. [PR #251](source:s1) notes soft length targets and explicit `pr-comment`, `lookFor`, and six-trigger `attention` rules were kept after stricter caps regressed evals.

Attention (tradeoff):
Compressing `SKILL.md` by 56.9% and four reference docs by 58.9% replaces narrative guidance with dense rules and soft length guides ([PR #251](source:s1)). Tighter prompts cut context cost but leave less room for worked prose if weaker models skim rules; decide whether the reported 14-case eval delta (`13/14` vs `12/14` pass, `38/89` vs `40/89` good) warrants adopting this wording.

Hunk refs for this concern:
- skills-next/comprehende/SKILL.md
- skills-next/comprehende/references/example.md
- skills-next/comprehende/references/powershell.md
- skills-next/comprehende/references/refresh.md
- skills-next/comprehende/references/theme.md