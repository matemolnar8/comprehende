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

Review concern 08 of 08: Impossible cases and hidden errors (`impossible`)

The what:

Removes checks for states the types rule out. Reads that hid every error now accept only a missing file and throw on the rest.

Attention (contract):
A broken file now stops the command. An unreadable `.env`, a corrupt `shiki-langs.json` or `shiki-themes.json`, and a failed `rubric` read used to count as missing. `--rescore` needs a readable `summary.json` here; the next branch lets a missing one through again.

Hunk refs for this concern:
- scripts/build-fixture.ts@44+41
- scripts/eval/case.ts@81+81
- scripts/eval/case.ts@105+108
- scripts/eval/checks.ts@71+71
- scripts/eval/env.ts@19+19
- scripts/eval/musecode.ts@20+19
- scripts/eval/run.ts@130+131
- scripts/pack-smoke.ts@213+213
- scripts/pack-smoke.ts@245+241
- scripts/pack-smoke.ts@271+265
- scripts/pages-review.ts@146+145
- src/api/agent-md.ts@30+30
- src/api/live.ts@399+380
- src/api/shiki-langs.ts@1+1
- src/api/shiki-langs.ts@80+81
- src/api/shiki-themes.ts@47+49
- src/api/snapshot.ts@132+132
- src/cli/commands.ts@145+145
- src/cli/commands.ts@363+363
- src/cli/commands.ts@385+385
- src/review/coverage.ts@129+123
- src/review/coverage.ts@416+410
- src/review/digest.ts@332+329
- src/review/refresh.ts@145+139
- src/server/http.ts@190+190
- src/ui/PierreDiff.tsx@351+352
- src/ui/PierreDiff.tsx@931+926
- src/ui/components/HunkView.tsx@100+97
- src/ui/components/MarkdownDiff.tsx@280+273
- src/ui/components/MarkdownDiff.tsx@722+712
- src/ui/components/NotePin.tsx@133+133
- src/ui/components/Overview.tsx@151+151
- src/ui/components/ReadingMark.tsx@54+54
- src/ui/lib/group-files.test.ts@8+8
- src/ui/lib/group-files.test.ts@26+28
- src/ui/lib/group-files.ts@1+1
- src/ui/lib/group-files.ts@30+30
- src/ui/lib/selection.ts@40+40
- src/ui/lib/selection.ts@121+120
- src/ui/lib/theme.ts@1+1
- src/ui/lib/theme.ts@173+173