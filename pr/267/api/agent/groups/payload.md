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

Review concern 04 of 08: Unread payload fields (`payload`)

The what:

`/api` payloads lose fields that no UI or agent code reads: commit author and date, hunk `header` and `language`, file `language`, coverage totals, the stale list, and hunk counts.

Attention (contract):
`serve` and exported sites return smaller JSON. A script outside this repo that reads `commits[].author`, `coverage.totalHunks`, `stale`, or a hunk `language` gets `undefined`. `review.json` itself keeps its shape.

Hunk refs for this concern:
- src/api/agent-md.test.ts@150+150
- src/api/agent-md.test.ts@173+169
- src/api/agent-md.test.ts@198+193
- src/api/agent-md.test.ts@221+215
- src/api/agent-md.test.ts@240+230
- src/api/export.test.ts@109+95
- src/api/image.test.ts@59+45
- src/api/live.ts@1+1
- src/api/live.ts@130+129
- src/api/live.ts@192+189
- src/api/live.ts@258+254
- src/api/live.ts@292+287
- src/api/live.ts@309+301
- src/api/live.ts@391+373
- src/api/live.ts@399+380
- src/api/live.ts@476+454
- src/api/types.ts@7+7
- src/api/types.ts@39+36
- src/api/types.ts@59+54
- src/api/types.ts@68+62
- src/api/types.ts@140+132
- src/api/types.ts@159+147
- src/api/types.ts@178+163
- src/api/types.ts@188+172
- src/git/diff.ts@675+670
- src/git/log.ts@1+1
- src/git/log.ts@27+25
- src/git/log.ts@38+35
- src/server/http.test.ts@48+33
- src/server/http.test.ts@61+46
- src/server/http.test.ts@73+57
- src/server/http.test.ts@96+78
- src/ui/lib/focus-markdown.pbt.test.ts@49+49
- src/ui/lib/focus.test.ts@12+12
- src/ui/lib/focus.test.ts@32+32
- src/ui/lib/load-diff-files.test.ts@9+9
- src/ui/lib/load-diff-files.test.ts@36+36
- src/ui/lib/review-comments.test.ts@21+21