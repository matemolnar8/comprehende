Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 832e715256e3bb217ec90ecbdb168957dd6a6437` and `git rev-parse --verify 354134d5e5674a2311a7bd630297d3637ac3c1a3` in this repository.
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

base (merge-base)  832e715256e3bb217ec90ecbdb168957dd6a6437

head               354134d5e5674a2311a7bd630297d3637ac3c1a3

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 832e715256e3bb217ec90ecbdb168957dd6a6437 354134d5e5674a2311a7bd630297d3637ac3c1a3

Commits:
- 354134d5 fix(ui): track viewed state by hunk so split files stay isolated across groups

Sources:
- ticket #261 Mark viewed state per hunk instead of whole file so split files stay isolated across groups.
  https://github.com/matemolnar8/comprehende/issues/261

The title:

Track viewed state by hunk across groups

The why:

[#261](source:s1) reports that marking a file viewed in one group collapses and marks it viewed in every other group holding hunks of the same file.

The what (medium):

Review payloads emit per-group hunk keys, and the UI tracks viewed state and reading counts by hunk instead of whole file path.

## Review concerns

### 01 Emit per-group hunk keys in review payload (`api-file-hunks`)

Adds `fileHunks` keyed by `hunkKey` to each `ApiReview` group and `unassigned`, so views outside an open group know which hunks belong to each file.

Attention (contract):
`ApiReview.groups[].fileHunks` and `unassigned.fileHunks` add canonical `hunkKey` arrays per head path while leaving `lockfiles` path-only. When `src/app.ts` splits across `app` (`@1+1`) and `app-test` (`@97+97`), each group payload carries only its own hunk key and matches `hunksPayload`.

[groups/api-file-hunks.md](groups/api-file-hunks.md)

### 02 Hunk-keyed viewed store, progress math, and shortcut (`viewed-state-store`)

Replaces path-based viewed state with canonical hunk keys (`useViewedHunks`, `ReadingFile`, `reviewReadingFiles`), falling back to `[path]` for hunk-less lockfiles, and updates `ReviewCtx` and the `v` shortcut.

Attention (contract):
A file counts as viewed in a group once all of its hunks in that group are marked, and counts as viewed overall only when every hunk across all groups and `unassigned` is marked. Pre-existing bare-path entries in `sessionStorage` are ignored for hunk-bearing files while remaining valid for lockfiles.

Depends on:
- 01 Emit per-group hunk keys in review payload (`api-file-hunks`)

[groups/viewed-state-store.md](groups/viewed-state-store.md)

### 03 Wire UI views and counts to hunk keys (`ui-viewed-consumers`)

Updates file cards, group toggles, navigation lists, sidebar, overview, header, mobile shell, and the UI catalogue to read and toggle per-file hunk keys.

Depends on:
- 02 Hunk-keyed viewed store, progress math, and shortcut (`viewed-state-store`)

[groups/ui-viewed-consumers.md](groups/ui-viewed-consumers.md)

### 04 Split-file viewed state browser regression test (`e2e-regression`)

Adds a Playwright test serving a fixture with `src/app.ts` split across two groups to verify per-group isolation, reload persistence, group toggle, and the `v` shortcut.

Depends on:
- 03 Wire UI views and counts to hunk keys (`ui-viewed-consumers`)

[groups/e2e-regression.md](groups/e2e-regression.md)