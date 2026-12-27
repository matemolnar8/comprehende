Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify e9046f741713f6f29e370c4e7f109d581091d892` and `git rev-parse --verify 48446df3a30832eec4b77e1077e6d734707c02d3` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames e9046f741713f6f29e370c4e7f109d581091d892 48446df3a30832eec4b77e1077e6d734707c02d3 -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  e9046f741713f6f29e370c4e7f109d581091d892

head               48446df3a30832eec4b77e1077e6d734707c02d3

Named refs at pin: origin/main ... t3/audit-codebase-slop

Read the diff:

git diff --find-renames e9046f741713f6f29e370c4e7f109d581091d892 48446df3a30832eec4b77e1077e6d734707c02d3

Review concern 06 of 08: Repeated logic (`repeats`)

The what:

Keeps one copy of logic that was written two or three times, such as `appendToMap`, the GitHub remote parser, the Shiki manifest reader, and the headless process runner.

Hunk refs for this concern:
- e2e/helpers.ts@1+1
- e2e/helpers.ts@15+16
- scripts/eval/github.test.ts@8+8
- scripts/eval/github.test.ts@75+74
- scripts/eval/github.ts@1+1
- scripts/eval/github.ts@17+19
- scripts/eval/github.ts@28+28
- scripts/eval/musecode.ts@1+1
- scripts/eval/musecode.ts@286+283
- scripts/eval/musecode.ts@455+433
- scripts/eval/musecode.ts@518+483
- scripts/eval/run.ts@28+28
- scripts/eval/run.ts@398+399
- scripts/ui-screenshots.ts@9+9
- scripts/ui-screenshots.ts@174+175
- src/api/shiki-langs.ts@80+81
- src/api/shiki-langs.ts@97+98
- src/api/shiki-themes.ts@1+1
- src/api/shiki-themes.ts@63+61
- src/git/log.test.ts@1+1
- src/git/log.test.ts@53+44
- src/review/coverage.ts@35+35
- src/review/coverage.ts@66+66
- src/review/digest.ts@9+9
- src/review/digest.ts@70+68
- src/review/digest.ts@128+126
- src/review/digest.ts@141+139
- src/review/digest.ts@157+155
- src/review/digest.ts@215+213
- src/review/digest.ts@400+396
- src/review/refresh.ts@19+19
- src/review/refresh.ts@62+62
- src/test/runtime-errors.ts@0+1
- src/ui/PierreDiff.tsx@29+29
- src/ui/PierreDiff.tsx@212+216
- src/ui/PierreDiff.tsx@256+259
- src/ui/PierreDiff.tsx@792+788
- src/ui/PierreDiff.tsx@865+861
- src/ui/PierreDiff.tsx@941+936
- src/ui/PierreDiff.tsx@959+953
- src/ui/components/HunkView.tsx@48+48
- src/ui/components/HunkView.tsx@345+341
- src/ui/components/HunkView.tsx@372+388
- src/ui/components/HunkView.tsx@462+462
- src/ui/lib/claims.ts@90+91
- src/ui/lib/source-display.ts@33+33
- vite-shiki-langs.ts@1+1
- vite-shiki-langs.ts@91+71
- vite-ui-assets.ts@5+5
- vite-ui-assets.ts@30+30