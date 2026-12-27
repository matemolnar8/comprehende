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

Review concern 07 of 08: Comments (`comments`)

The what:

Deletes comments that repeat the code and corrects ones that said something untrue.

Hunk refs for this concern:
- .agents/skills/comprehende/references/review.schema.json@347+347
- .agents/skills/comprehende/references/review.schema.json@428+427
- docs/glossary.md@22+22
- docs/glossary.md@58+58
- e2e/fuzz.spec.ts@59+59
- e2e/fuzz.spec.ts@81+78
- e2e/fuzz.spec.ts@160+156
- e2e/ui.spec.ts@235+235
- e2e/ui.spec.ts@251+251
- e2e/ui.spec.ts@260+260
- e2e/ui.spec.ts@269+268
- e2e/ui.spec.ts@281+279
- e2e/ui.spec.ts@314+311
- e2e/ui.spec.ts@329+326
- e2e/ui.spec.ts@345+342
- e2e/ui.spec.ts@374+371
- e2e/ui.spec.ts@395+392
- e2e/ui.spec.ts@403+399
- e2e/ui.spec.ts@900+896
- e2e/ui.spec.ts@963+958
- e2e/ui.spec.ts@1156+1150
- e2e/ui.spec.ts@1232+1225
- e2e/ui.spec.ts@1567+1559
- e2e/ui.spec.ts@1601+1593
- e2e/ui.spec.ts@1634+1625
- scripts/eval/checks.ts@385+384
- scripts/eval/clone.ts@70+70
- scripts/eval/telemetry.ts@50+50
- skills-next/comprehende/references/review.schema.json@347+347
- skills-next/comprehende/references/review.schema.json@428+427
- src/git/moved.test.ts@105+99
- src/git/moved.ts@1+1
- src/git/moved.ts@204+204
- src/review/batch.pbt.test.ts@95+95
- src/review/digest.ts@302+300
- src/review/digest.ts@332+329
- src/review/digest.ts@418+414
- src/review/facts.ts@138+138
- src/review/facts.ts@177+176
- src/review/facts.ts@201+199
- src/schema/cli-pin.ts@12+12
- src/schema/image.ts@52+42
- src/schema/review.schema.json@347+347
- src/schema/review.schema.json@428+427
- src/schema/review.ts@88+88
- src/schema/review.ts@99+99
- src/ui/components/ImageDiff.tsx@326+326
- src/ui/components/Inspector.tsx@290+285
- src/ui/components/YourComments.tsx@203+203
- src/ui/components/YourComments.tsx@255+254
- src/ui/lib/markdown-diff.ts@565+565
- src/ui/lib/markdown-diff.ts@730+729
- src/ui/lib/markdown-diff.ts@776+774
- src/ui/lib/review-comments.ts@50+50
- src/ui/lib/theme.ts@227+225