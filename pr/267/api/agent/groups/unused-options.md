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

Review concern 03 of 08: Options with one value (`unused-options`)

The what:

Removes options, props, variants and one-use wrappers that every caller leaves at the same value. Each file note names what went.

Hunk refs for this concern:
- e2e/fuzz.spec.ts@218+213
- scripts/build-fixture.ts@7+7
- scripts/eval/claudecode.ts@175+175
- scripts/eval/claudecode.ts@198+196
- scripts/eval/cursor.ts@201+201
- scripts/eval/cursor.ts@224+222
- scripts/eval/musecode.ts@106+105
- scripts/eval/musecode.ts@240+242
- scripts/eval/report.ts@9+9
- scripts/eval/report.ts@275+274
- scripts/eval/run.ts@53+53
- scripts/eval/run.ts@65+65
- scripts/pages-review.ts@39+39
- src/api/export.test.ts@62+48
- src/api/image.test.ts@107+90
- src/api/live.ts@337+325
- src/api/live.ts@367+349
- src/api/lockfile.test.ts@109+94
- src/git/blob.ts@55+49
- src/git/blob.ts@70+63
- src/git/diff.ts@665+662
- src/review/show.ts@22+22
- src/schema/image.test.ts@14+14
- src/schema/image.ts@52+42
- src/schema/image.ts@83+72
- src/server/http.ts@244+242
- src/test/covering-document.test.ts@47+28
- src/test/covering-document.test.ts@71+54
- src/ui/App.tsx@521+520
- src/ui/PierreDiff.tsx@560+556
- src/ui/PierreDiff.tsx@570+566
- src/ui/PierreDiff.tsx@581+577
- src/ui/PierreDiff.tsx@865+861
- src/ui/components/HashLink.tsx@1+1
- src/ui/components/HashLink.tsx@10+10
- src/ui/components/HashLink.tsx@22+21
- src/ui/components/Header.tsx@84+84
- src/ui/components/HunkView.tsx@48+48
- src/ui/components/HunkView.tsx@84+84
- src/ui/components/InlineMd.tsx@10+10
- src/ui/components/InlineMd.tsx@59+58
- src/ui/components/InlineMd.tsx@84+81
- src/ui/components/InlineMd.tsx@108+102
- src/ui/components/Inspector.tsx@129+129
- src/ui/components/Kicker.tsx@71+69
- src/ui/components/MarkdownDiff.tsx@191+191
- src/ui/components/MarkdownDiff.tsx@208+208
- src/ui/components/MarkdownDiff.tsx@230+230
- src/ui/components/SourceList.tsx@16+16
- src/ui/components/SourceList.tsx@34+32
- src/ui/components/WaitMark.tsx@2+2
- src/ui/components/YourComments.tsx@328+326
- src/ui/components/YourComments.tsx@354+348
- src/ui/components/YourComments.tsx@506+497
- src/ui/components/ui/alert-dialog.tsx@33+33
- src/ui/components/ui/alert-dialog.tsx@58+55
- src/ui/components/ui/alert-dialog.tsx@71+65
- src/ui/components/ui/alert-dialog.tsx@87+78
- src/ui/components/ui/alert-dialog.tsx@109+97
- src/ui/components/ui/alert-dialog.tsx@142+114
- src/ui/components/ui/badge.tsx@1+1
- src/ui/components/ui/badge.tsx@10+9
- src/ui/components/ui/badge.tsx@38+33
- src/ui/components/ui/button-group.tsx@1+1
- src/ui/components/ui/button.tsx@13+13
- src/ui/components/ui/button.tsx@21+20
- src/ui/components/ui/dropdown-menu.tsx@7+7
- src/ui/components/ui/dropdown-menu.tsx@120+88
- src/ui/components/ui/hover-card.tsx@12+12
- src/ui/components/ui/resizable.tsx@16+16
- src/ui/components/ui/resizable.tsx@32+26
- src/ui/components/ui/separator.tsx@4+4
- src/ui/components/ui/separator.tsx@12+11
- src/ui/components/ui/sheet.tsx@7+7
- src/ui/components/ui/sheet.tsx@67+64
- src/ui/components/ui/sheet.tsx@89+84
- src/ui/components/ui/toggle.tsx@1+1
- src/ui/components/ui/tooltip.tsx@2+2
- src/ui/components/ui/tooltip.tsx@25+16
- src/ui/components/ui/tooltip.tsx@33+23
- src/ui/lib/wait.ts@14+14