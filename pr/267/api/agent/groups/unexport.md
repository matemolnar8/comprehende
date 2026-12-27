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

Review concern 02 of 08: Local-only exports (`unexport`)

The what:

Drops the `export` keyword from names that only their own file uses. The code itself does not change.

Hunk refs for this concern:
- scripts/docs-claims.ts@42+42
- scripts/docs-claims.ts@108+108
- scripts/eval/add-case.ts@19+19
- scripts/eval/args.ts@40+40
- scripts/eval/args.ts@61+61
- scripts/eval/args.ts@185+185
- scripts/eval/case.ts@49+49
- scripts/eval/case.ts@97+100
- scripts/eval/checks.ts@12+12
- scripts/eval/checks.ts@41+41
- scripts/eval/claudecode.ts@73+73
- scripts/eval/clone.ts@117+117
- scripts/eval/compare.ts@7+7
- scripts/eval/compare.ts@135+135
- scripts/eval/cursor.ts@53+53
- scripts/eval/github.ts@61+48
- scripts/eval/graders.ts@49+49
- scripts/eval/headless.ts@1+1
- scripts/eval/headless.ts@36+36
- scripts/eval/infra.ts@1+1
- scripts/eval/infra.ts@49+49
- scripts/eval/musecode.ts@40+39
- scripts/eval/musecode.ts@49+48
- scripts/eval/musecode.ts@144+146
- scripts/eval/musecode.ts@346+324
- scripts/eval/report.ts@125+124
- scripts/eval/result.ts@171+171
- scripts/eval/result.ts@267+267
- scripts/eval/telemetry.ts@7+7
- scripts/fixture-smoke.ts@16+16
- scripts/fixture-smoke.ts@67+67
- scripts/pages-review.ts@9+9
- scripts/pages-review.ts@30+30
- scripts/pages-review.ts@39+39
- scripts/pages-review.ts@50+49
- scripts/pages-review.ts@117+116
- scripts/pages-review.ts@190+197
- scripts/pages-review.ts@259+266
- scripts/pages-review.ts@322+329
- scripts/taste/round.ts@21+21
- scripts/taste/round.ts@44+44
- scripts/taste/round.ts@91+91
- scripts/ui-screenshots.ts@236+222
- scripts/ui-screenshots.ts@290+276
- src/api/agent-md.ts@4+4
- src/api/shiki-langs.ts@65+66
- src/api/snapshot.ts@20+20
- src/cli/args.ts@36+36
- src/cli/args.ts@52+52
- src/cli/args.ts@215+208
- src/cli/commands.ts@127+127
- src/cli/commands.ts@145+145
- src/cli/commands.ts@238+238
- src/cli/commands.ts@406+406
- src/cli/main.ts@28+28
- src/git/blob.ts@2+2
- src/git/blob.ts@55+49
- src/git/log.ts@1+1
- src/git/repo.ts@13+13
- src/review/batch.ts@21+21
- src/review/batch.ts@358+358
- src/review/coverage.ts@57+57
- src/review/draft.ts@66+66
- src/review/refresh.ts@19+19
- src/review/refresh.ts@36+36
- src/review/refresh.ts@53+53
- src/review/refresh.ts@62+62
- src/review/show.ts@1+1
- src/review/show.ts@46+46
- src/schema/anchor.ts@2+2
- src/schema/cli-pin.ts@1+1
- src/schema/hunk-meta.ts@44+44
- src/schema/hunk-meta.ts@52+52
- src/schema/identity.ts@16+16
- src/schema/skill-sync.ts@10+10
- src/schema/source.ts@129+135
- src/schema/theme.ts@43+43
- src/schema/theme.ts@69+69
- src/schema/theme.ts@91+91
- src/schema/theme.ts@122+122
- src/schema/theme.ts@180+180
- src/server/http.ts@9+9
- src/server/http.ts@17+17
- src/test/covering-document.ts@10+10
- src/test/init-repo.ts@42+42
- src/test/init-repo.ts@94+94
- src/test/png.ts@1+1
- src/ui/PierreDiff.tsx@47+52
- src/ui/PierreDiff.tsx@326+327
- src/ui/PierreDiff.tsx@676+672
- src/ui/catalogue/entries.ts@1+1
- src/ui/components/Changes.tsx@22+22
- src/ui/components/ImageDiff.tsx@26+26
- src/ui/components/InlineMd.tsx@59+58
- src/ui/components/NotePin.tsx@17+17
- src/ui/components/YourComments.tsx@62+62
- src/ui/components/YourComments.tsx@203+203
- src/ui/components/YourComments.tsx@328+326
- src/ui/components/ui/badge.tsx@53+45
- src/ui/lib/agent-targets.ts@41+41
- src/ui/lib/claims.ts@6+6
- src/ui/lib/files-pane.ts@7+7
- src/ui/lib/focus.ts@54+54
- src/ui/lib/narrow.ts@1+1
- src/ui/lib/parts.ts@103+103
- src/ui/lib/relocation.ts@1+1
- src/ui/lib/review-comments.ts@59+58
- src/ui/lib/review-comments.ts@139+138
- src/ui/lib/review-comments.ts@162+161
- src/ui/lib/review-ref.ts@1+1
- src/ui/lib/selection.ts@15+15
- src/ui/lib/storage.ts@24+24
- src/ui/lib/theme.ts@8+8
- src/ui/lib/theme.ts@89+89
- src/ui/lib/viewed-files.ts@8+8