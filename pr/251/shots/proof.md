# Verification & Proof Report

## Size & Readability vs `main` (`48139876`)

| Artifact | `main` (`48139876`) | This PR (`e19d671f`) | Delta |
| --- | --- | --- | --- |
| `skills-next/comprehende/SKILL.md` | 4,749 words / 28,060 B | **2,047 words / 14,088 B** | **-56.9% words / -49.8% bytes** |
| All 5 hand-written skill docs | 7,592 words / 47,554 B | **3,121 words / 23,621 B** | **-58.9% words / -50.3% bytes** |
| Non-test `src/` (`*.ts`, `*.tsx`, `*.css`) | 180 files / 26,600 lines (842 comments) | **130 files / 23,089 lines (708 comments)** | **-27.8% files / -13.2% lines** |

## Graded Eval Comparison (14 cases)

Producer: `muse-spark-1.3-contributor`. Grader: `muse-ember-1.0`. Side-by-side full 14-case graded runs comparing `main` (`48139876`) against this PR's halved skill.

| Metric | `main` (`48139876`) | Halved Skill (PR) | Delta |
| --- | --- | --- | --- |
| Deterministic `pass` | 12/14 (85.7%) | **13/14 (92.9%)** | **+7.1 pp** |
| `must` | 43/52 (82.7%) | **44/52 (84.6%)** | **+1.9 pp** |
| `good` | 40/89 (44.9%) | **38/89 (42.7%)** | **-2.2 pp** (< 2.5%) |
| `mustNot` violations | 3/71 (4.2%) | **1/71 (1.4%)** | **-2.8 pp** |
| `falseBullets` | 4 (328/332 = 98.8% true) | **1 (309/310 = 99.7% true)** | **+0.9 pp** |
| `cli-hunt` | 0/154 | **0/179** | **0** |
| Total case time | 70m 39s | **65m 49s** | **-4m 50s** |

## 4-Model Readability Council

| Reviewer | Verdict | Readability vs `main` | Score | Risk (Damage / Reach / Complexity) |
| --- | --- | --- | --- | --- |
| Claude Opus 5.5 (senior, R2) | APPROVE (with runtime dep approval) | BETTER | 8/10 | medium / medium / medium |
| Gemini 4 Neon (R2) | APPROVE | BETTER | 9/10 | low / high / medium |
| Muse Wonder 1.0 (R3) | APPROVE | BETTER | 8/10 | low / low / low |
| Grok 4.7 (R3) | APPROVE | BETTER | 8/10 | low / low / low |

## Local Verification Checks

- `pnpm generate:schema && pnpm sync:skill && pnpm check:skill` — passed.
- `pnpm check:changed` — 148 files formatted, 0 lint warnings/errors (136 files), 0 type errors (290 files), **117/117 test files (698/698 tests)** passed (including new malformed `similarity index` regression test in `src/git/diff.test.ts` and property-based tests).
- `pnpm build && pnpm fixture:smoke && pnpm pack:smoke` — passed (`dist/cli/main.js` 214.06 kB, packed tarball runtime dependencies verified as `["culori", "zod"]`).
- `pnpm test:ui` — **31/31 Playwright tests** passed (8/8 golden screenshots pixel-identical, 4/4 seeded UI state-machine fuzz suites on live/export/900px/mobile, 19/19 UI tests).
- `pnpm ui:screenshots` — 10/10 scenes captured with zero console, page, or HTTP errors.

## UI Screenshots (Live App)

### Overview (Light, 1440×900)

![Overview light](./1-overview.light.png)

### Group Diff (Dark, 1440×900)

![Group diff dark](./2-group.dark.png)

### Inspector Blame (Dark, 1440×900)

![Inspector blame dark](./4-inspector-blame.dark.png)

### Image Diff (Light, 1440×900)

![Image diff light](./5-images.light.png)

### Mobile Group (Dark, 390×844)

![Mobile group dark](./6-mobile-group.dark.png)

### Comments & Prompt Sheet (Light, 1440×900)

![Comments prompt sheet light](./9-comments-prompt.light.png)

Created with gemini-4-neon in T3 Code (reviewed by claude-opus-5.5, gemini-4-neon, muse-wonder-1.0, and grok-4.7).
