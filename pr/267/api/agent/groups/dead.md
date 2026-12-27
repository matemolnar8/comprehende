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

Review concern 01 of 08: Dead code (`dead`)

The what:

Deletes functions, types, re-exports, shadcn parts and CSS that nothing calls. Each file note names what went.

Hunk refs for this concern:
- scripts/eval/report.ts@37+37
- src/api/live.ts@52+52
- src/api/live.ts@67+66
- src/api/live.ts@462+440
- src/api/live.ts@476+454
- src/api/shiki-langs.test.ts@1+1
- src/api/shiki-langs.test.ts@114+107
- src/api/shiki-langs.ts@1+1
- src/api/shiki-langs.ts@97+98
- src/api/types.ts@1+1
- src/api/types.ts@27+26
- src/api/types.ts@188+172
- src/cli/args.ts@60+60
- src/cli/args.ts@252+245
- src/cli/args.ts@263+256
- src/cli/args.ts@283+276
- src/cli/args.ts@297+290
- src/cli/args.ts@309+302
- src/git/blob.ts@2+2
- src/git/blob.ts@36+36
- src/git/blob.ts@80+73
- src/git/diff.ts@45+45
- src/git/diff.ts@55+55
- src/git/diff.ts@66+66
- src/git/exec.ts@1+1
- src/git/repo.ts@1+1
- src/git/repo.ts@41+41
- src/git/worktree.test.ts@49+44
- src/review/digest.ts@9+9
- src/review/digest.ts@302+300
- src/schema/image.ts@1+1
- src/schema/image.ts@24+15
- src/schema/image.ts@40+31
- src/schema/review.ts@120+120
- src/schema/review.ts@133+133
- src/schema/review.ts@148+148
- src/schema/review.ts@323+323
- src/schema/review.ts@350+343
- src/schema/review.ts@362+355
- src/schema/review.ts@399+389
- src/schema/review.ts@409+399
- src/schema/source.ts@1+1
- src/schema/source.ts@129+135
- src/schema/source.ts@166+172
- src/schema/theme-contrast.test.ts@6+6
- src/schema/theme-contrast.test.ts@125+123
- src/schema/theme.ts@1+1
- src/schema/theme.ts@231+231
- src/schema/types.ts@4+4
- src/schema/types.ts@44+38
- src/ui/App.tsx@399+399
- src/ui/PierreDiff.tsx@66+71
- src/ui/api.ts@70+70
- src/ui/catalogue/CatalogueApp.tsx@84+84
- src/ui/components/Kicker.tsx@2+2
- src/ui/components/MarkdownDiff.tsx@951+941
- src/ui/components/MarkdownDiff.tsx@1072+1061
- src/ui/components/ui/alert-dialog.tsx@58+55
- src/ui/components/ui/alert-dialog.tsx@71+65
- src/ui/components/ui/alert-dialog.tsx@87+78
- src/ui/components/ui/alert-dialog.tsx@109+97
- src/ui/components/ui/alert-dialog.tsx@166+135
- src/ui/components/ui/button-group.tsx@1+1
- src/ui/components/ui/button-group.tsx@75+15
- src/ui/components/ui/dropdown-menu.tsx@1+1
- src/ui/components/ui/dropdown-menu.tsx@7+7
- src/ui/components/ui/dropdown-menu.tsx@35+30
- src/ui/components/ui/dropdown-menu.tsx@120+88
- src/ui/components/ui/dropdown-menu.tsx@158+122
- src/ui/lib/image-loader.ts@7+7
- src/ui/lib/image-loader.ts@32+31
- src/ui/lib/image-loader.ts@133+132
- src/ui/lib/review-ref.test.ts@18+18
- src/ui/lib/review-ref.ts@1+1
- src/ui/lib/review-ref.ts@15+12
- src/ui/lib/sources-context.tsx@2+2
- src/ui/styles.css@134+134
- src/ui/vite-env.d.ts@1+0