Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify a7b80ed677805cf1f4023d3912ffc69abafadda1` and `git rev-parse --verify c9676662baec904879fec754e58dc5e088949c64` in this repository.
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

base (merge-base)  a7b80ed677805cf1f4023d3912ffc69abafadda1

head               c9676662baec904879fec754e58dc5e088949c64

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames a7b80ed677805cf1f4023d3912ffc69abafadda1 c9676662baec904879fec754e58dc5e088949c64

Commits:
- c9676662 chore: address round 2 review nits
- d7a0a9af fix: address round 1 review findings
- 30fa6880 Merge remote-tracking branch 'origin/main' into chore/agentic-dx-hardening
- c9376745 fix(ci): avoid shellcheck SC2016 in npm version check
- 5257d65c chore(dx): harden hooks, schema invariants, property tests, and UI fuzzing
- 71ddb21e fix(api): add missing liveByPath to live.test.ts fixture

The title:

Harden hooks, schema invariants, property tests, and UI fuzzing

The what (large):

Pushes repo rules into hooks, types, and validators, adds fast-check property suites, and upgrades UI error observability and fuzzing.

## Review concerns

### 01 Source union, cycle check, and partial guard (`source-union-and-cycles`)

Turns `Source` into a Zod discriminated union, rejects `dependsOn` cycles iteratively, drops legacy `tickets`, and adds a compile-time field reminder to `extractPartialReview`.

Attention (contract):
`reviewDocumentSchema` drops the legacy top-level `tickets` field (deprecated since 0.7.0) and now rejects cyclic `dependsOn` graphs. Any old `review.json` still using `tickets` fails parsing with an unknown-field error instead of migrating into `sources`.

[groups/source-union-and-cycles.md](groups/source-union-and-cycles.md)

### 02 Adopt narrowed Source and API boundary parsing (`source-url-callers`)

Updates UI, API, and eval callers to use `sourceUrl` and `isLinePinned`, and parses `ApiReview.document` through `parseReviewDocument` in `fetchReview`.

Depends on:
- 01 Source union, cycle check, and partial guard (`source-union-and-cycles`)

[groups/source-url-callers.md](groups/source-url-callers.md)

### 03 Parse script JSON boundaries and smoke exports (`script-boundary-parsing`)

Replaces unchecked `as` JSON casts in eval, taste, and fixture-smoke scripts with Zod or record narrowing, and runs `exportStaticSite` during `--no-graders` smoke evals.

[groups/script-boundary-parsing.md](groups/script-boundary-parsing.md)

### 04 Synced JSON Schema copies (`generated-schema`)

Identical `review.schema.json` output generated from `review.ts` across canonical and skill copies; safe to skip.

Depends on:
- 01 Source union, cycle check, and partial guard (`source-union-and-cycles`)

[groups/generated-schema.md](groups/generated-schema.md)

### 05 Pre-commit schema guard, lint, and repo hygiene (`hooks-and-lint`)

Makes pre-commit catch stale `review.schema.json` on `src/schema/` edits, locks down Oxlint rules and repo-hygiene tests, and tightens the CI npm version check.

[groups/hooks-and-lint.md](groups/hooks-and-lint.md)

### 06 Prune migrated prose and stale cleanup (`prose-and-cleanup`)

Removes duplicated eval and Cursor Cloud text from `AGENTS.md`, trims migrated mechanical rules from `BUGBOT.md`, and removes obsolete `localStorage` cleanup.

[groups/prose-and-cleanup.md](groups/prose-and-cleanup.md)

### 07 fast-check property suites (`property-based-tests`)

Adds `fast-check` as a devDependency and seven property-based test suites covering git diff/quote parsing, moved-line matching, hunk identity, coverage/refresh, batch packing, focus/markdown slicing, and API paths.

[groups/property-based-tests.md](groups/property-based-tests.md)

### 08 UI error logging, fuzzing, and snapshot refresh (`ui-observability-and-fuzzing`)

Logs HTTP 5xx errors in `serve`, fails Playwright and screenshot runs on browser or API errors, adds a 900px overflow test and seeded state-machine UI fuzzer, and adds a Linux snapshot-refresh workflow.

[groups/ui-observability-and-fuzzing.md](groups/ui-observability-and-fuzzing.md)