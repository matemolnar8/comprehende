Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 2d90517e0ff1c7c71c08c610c6c61d997102027b` and `git rev-parse --verify 1a7db52827c77b0aef60c2b02d2bd7342bc524c0` in this repository.
   Done when both objects exist.

2. Choose the relevant review concerns.
   Read Review concerns. Fetch a concern file only when that concern is relevant to the question.
   Done when every concern the question touches has its markdown loaded.

3. Answer from live git.
   Follow those files. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  2d90517e0ff1c7c71c08c610c6c61d997102027b

head               1a7db52827c77b0aef60c2b02d2bd7342bc524c0

Named refs at pin: origin/main ... perf/blame-runs

Read the diff:

git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b 1a7db52827c77b0aef60c2b02d2bd7342bc524c0

Commits:
- 1a7db528 test(server): read the first blame run directly
- 87b2b30a Merge remote-tracking branch 'origin/main' into perf/blame-runs
- 4a1d59d6 perf(export): send blame text once and commit details once per run

Sources:
- transcript Task Shrink the blame JSON; keep the screen the same and `src/schema` untouched.
- pr PR #285
  https://github.com/matemolnar8/comprehende/pull/285

The title:

Send blame as runs and text once

The why:

[The blame payload repeated the commit details on every line](source:s1), which made up most of the JSON in an export.

The what (small):

`ApiBlame` holds one entry per run of lines from the same commit, plus the file text once.

Things to check:
- [The task says to state what happens when an old tab reads the new JSON](source:s1). There is no fallback: when the UI and the blame JSON come from different versions, opening Blame throws and the page goes blank until a reload. [The PR](source:s2) lists this as a downside.

## Review concerns

### 01 Blame payload as runs (`blame-runs`)

`blamePayload` groups the lines with `groupBlameRuns` and sends `{ runs, content }`. The Inspector reads both as they are and no longer groups or joins lines.

Attention (contract):
`ApiBlame.lines` is gone. A tab opened before an export is published again keeps the old script: it reads `payload.lines`, gets `undefined`, and throws when the user opens Blame. The new UI throws in the same way on old JSON. Decide if a reload is an acceptable fix.

[groups/blame-runs.md](groups/blame-runs.md)