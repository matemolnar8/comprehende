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

Review concern 05 of 08: Tests (`tests`)

The what:

`tempRoots()` and one server teardown replace cleanup code pasted in each test file. Tests that repeat another test, or that cannot fail, are cut or made to fail when the code breaks.

Hunk refs for this concern:
- scripts/eval/args.test.ts@172+172
- scripts/eval/case.test.ts@2+2
- scripts/eval/case.test.ts@70+65
- scripts/eval/checks.test.ts@1+1
- scripts/eval/checks.test.ts@100+95
- scripts/eval/checks.test.ts@154+148
- scripts/eval/clone.test.ts@1+1
- scripts/eval/graders.test.ts@146+146
- scripts/eval/packet.test.ts@1+1
- scripts/eval/skill.test.ts@1+1
- scripts/eval/skill.test.ts@52+47
- scripts/eval/telemetry.test.ts@115+115
- scripts/pages-review.test.ts@1+1
- scripts/pages-review.test.ts@17+17
- scripts/setup-worktree.test.ts@1+1
- src/api/export.test.ts@1+1
- src/api/export.test.ts@17+17
- src/api/image.test.ts@1+1
- src/api/image.test.ts@11+11
- src/api/live.test.ts@4+4
- src/api/live.test.ts@35+73
- src/api/live.test.ts@144+158
- src/api/live.test.ts@266+253
- src/api/live.test.ts@370+330
- src/api/live.test.ts@522+455
- src/api/live.test.ts@652+566
- src/api/lockfile.test.ts@2+2
- src/api/lockfile.test.ts@11+10
- src/api/shiki-langs.test.ts@1+1
- src/api/shiki-themes.test.ts@1+1
- src/api/shiki-themes.test.ts@13+12
- src/cli/args.test.ts@1+1
- src/cli/args.test.ts@192+192
- src/cli/commands.test.ts@1+1
- src/cli/commands.test.ts@25+24
- src/git/blame.test.ts@1+1
- src/git/blob.test.ts@1+1
- src/git/blob.test.ts@13+12
- src/git/diff.test.ts@3+3
- src/git/diff.test.ts@23+22
- src/git/diff.test.ts@229+229
- src/git/exec.test.ts@1+1
- src/git/generated.test.ts@1+1
- src/git/isolation.test.ts@2+2
- src/git/log.test.ts@1+1
- src/git/moved.test.ts@1+1
- src/git/repo.test.ts@2+2
- src/git/repo.test.ts@12+11
- src/git/worktree.test.ts@1+1
- src/review/coverage-refresh.pbt.test.ts@2+2
- src/review/coverage-refresh.pbt.test.ts@136+135
- src/review/coverage.test.ts@2+2
- src/review/coverage.test.ts@60+45
- src/review/facts.test.ts@1+1
- src/review/facts.test.ts@13+12
- src/review/facts.test.ts@23+23
- src/review/load.test.ts@1+1
- src/review/pins.test.ts@2+2
- src/review/refresh.test.ts@1+1
- src/review/refresh.test.ts@22+21
- src/review/skeleton.test.ts@1+1
- src/review/skeleton.test.ts@37+29
- src/schema/review.schema.test.ts@2+2
- src/schema/review.schema.test.ts@10+10
- src/schema/review.ts@388+378
- src/schema/theme-contrast.test.ts@6+6
- src/schema/theme-contrast.test.ts@186+182
- src/schema/theme.ts@91+91
- src/server/http.test.ts@2+2
- src/server/http.test.ts@13+12
- src/test/covering-document.test.ts@2+2
- src/test/covering-document.test.ts@12+11
- src/test/serve-fixture.ts@0+1
- src/test/temp-roots.ts@0+1
- src/ui/lib/agent-targets.test.ts@14+14
- src/ui/lib/claims.test.ts@180+180
- src/ui/lib/files-pane.test.ts@5+5
- src/ui/lib/files-pane.test.ts@102+101
- src/ui/lib/load-diff-files.test.ts@23+23