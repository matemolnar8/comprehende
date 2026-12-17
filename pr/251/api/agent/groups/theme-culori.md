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

Review concern 03 of 13: Adopt culori for theme contrast (`theme-culori`)

Part: Codebase

The what:

Adds runtime dependency `culori` (`^4.0.2`), merges `theme-contrast.ts` into `src/schema/theme.ts` using `culori` color parsing and WCAG math, and updates `scripts/pack-smoke.ts` and the contrast test import. [PR #251](source:s1) chooses `culori` over keeping ~350 lines of hand-rolled CSS Color 4 and WCAG math.

Attention (contract):
`parseCssColor` in `src/schema/theme.ts` now delegates CSS Color 4 parsing and WCAG contrast to new runtime dependency `culori` (`^4.0.2`), relying on regex `NONE_ALPHA` to map `/ none)` to alpha `0` where `culori` returns `undefined`. An edge color string that `culori` parses differently from the old parser shifts whether `checkThemeContrast` checks or flags it `unchecked`, and npm installs now pull `culori` alongside `zod` ([PR #251](source:s1)). Decide whether that dependency and parser shift are acceptable.

Hunk refs for this concern:
- package.json@57+57
- package.json@67+68
- scripts/pack-smoke.ts
- src/schema/theme.ts
- src/schema/theme-contrast.ts
- src/schema/theme-contrast.test.ts