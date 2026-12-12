Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c3ec8612d0896862f04f0543ec82a3217a70d58b` and `git rev-parse --verify e0f2cb8441bf499a78f5616bb6c83abd709d2dda` in this repository.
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

base (merge-base)  c3ec8612d0896862f04f0543ec82a3217a70d58b

head               e0f2cb8441bf499a78f5616bb6c83abd709d2dda

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames c3ec8612d0896862f04f0543ec82a3217a70d58b e0f2cb8441bf499a78f5616bb6c83abd709d2dda

Commits:
- e0f2cb84 Derive draft why regexes from template functions
- 0a5508dd Address PR-2 review findings: exact Draft templates, dedup PartialDraftTarget, cap stale candidates
- dd43fb21 Improve validate diagnostics, reject draft stubs, and validate in one pass

Sources:
- pr PR #238
  https://github.com/matemolnar8/comprehende/pull/238

The title:

Show JSON positions, live hunk candidates, draft stubs, and schema+git errors in one validate pass

The why:

[PR #238](source:s1) eliminates wasted fix turns caused by validate hiding JSON syntax positions, printing stale refs without nearby live hunks, stopping before live-git checks on schema failures, and accepting unfilled draft stubs.

The what (medium):

Improves validate diagnostics by surfacing JSON syntax positions, nearby live hunk candidates for stale refs, exact draft-stub rejection, and single-pass schema plus live-git validation.

## Review concerns

### 01 Draft stub sentinels and rejection (`draft-stubs`)

Centralizes generated draft sentinel strings in `draft.ts` and rejects unfilled stub prose or empty group summaries during `validate` while leaving `serve` and `export` draft-compatible.

Attention (contract):
`cmdValidate` now rejects freshly generated `review`, `pregroup`, and `refresh` drafts until their placeholder `title`, `summary`, `group.summary`, and `Draft:` `why` templates are replaced, while `loadDocument`, `serve`, and `export` still accept them. Exact template regexes derived from `DRAFT_PREGROUP_WHY.mirror` and `draftUpdateWhy` avoid rejecting legitimate quoted titles such as `Draft: Support SSO login`.

[groups/draft-stubs.md](groups/draft-stubs.md)

### 02 Live hunk candidates for stale refs (`stale-candidates`)

Exposes `liveByPath` on `ReviewCoverage` so `coverageErrors` prints up to five nearest live candidate hunk refs beside each stale ref.

[groups/stale-candidates.md](groups/stale-candidates.md)

### 03 JSON error positions and partial validate parse (`single-pass-parse`)

Preserves `JSON.parse` syntax error positions in `parse.ts` and adds `parseReviewJsonForValidate` so `validate` can still run live-git and draft checks when schema validation fails.

[groups/single-pass-parse.md](groups/single-pass-parse.md)

### 04 Single-pass validate wiring (`validate-pipeline`)

Wires `cmdValidate` in `commands.ts` to combine schema, live-git, and draft-stub errors in one pass, and switches `cmdPregroup` to shared `draft.ts` sentinels.

Depends on:
- 01 Draft stub sentinels and rejection (`draft-stubs`)
- 02 Live hunk candidates for stale refs (`stale-candidates`)
- 03 JSON error positions and partial validate parse (`single-pass-parse`)

[groups/validate-pipeline.md](groups/validate-pipeline.md)