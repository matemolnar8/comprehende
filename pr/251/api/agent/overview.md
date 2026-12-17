Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 48139876b4b575d08688c0b0eb621d124ffc153a` and `git rev-parse --verify e19d671fe9e68aa7e7ee892a6a9ad159d40eecec` in this repository.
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

base (merge-base)  48139876b4b575d08688c0b0eb621d124ffc153a

head               e19d671fe9e68aa7e7ee892a6a9ad159d40eecec

Named refs at pin: origin/main ... origin/t3/halve-skill-code-length

Read the diff:

git diff --find-renames 48139876b4b575d08688c0b0eb621d124ffc153a e19d671fe9e68aa7e7ee892a6a9ad159d40eecec

Commits:
- e19d671f refactor: halve skill prose and simplify codebase with culori, pngjs, and ReviewProvider

Sources:
- pr PR #251 Halves skill docs and simplifies codebase with culori, pngjs, ReviewProvider, and module consolidation.
  https://github.com/matemolnar8/comprehende/pull/251
- pr-comment cursor on PR #251
  https://github.com/matemolnar8/comprehende/pull/251#issuecomment-7800949922
- pr-comment cursor on PR #251
  https://github.com/matemolnar8/comprehende/pull/251#pullrequestreview-6388211564

The title:

refactor: halve skill prose and simplify codebase while improving readability

The why:

[PR #251](source:s1) targets two maintenance burdens: skill prose had grown past 7,500 words across five Markdown files, and the codebase carried hand-rolled CSS Color 4/WCAG math, a manual PNG codec, deep React prop drilling, and four nested preference providers. The goal is to halve skill length and simplify the codebase while preserving full functionality and improving readability.

The what (very large):

Halves the five skill Markdown docs with synced copies, and simplifies the codebase by adopting `culori` and `pngjs`, consolidating backend and UI modules, and replacing nested providers with `ReviewProvider` and `persistedStore`.

Things to check:
- [cursor on PR #251](source:s2) reports that Bugbot could not run because the Cursor usage limit was reached, so no automated Bugbot pass checked head.
- [cursor on PR #251](source:s3) flags this 203-file refactor as high risk above the automated approval threshold and leaves it unapproved with no reviewers assigned.
- [PR #251](source:s1) asks reviewers to inspect the external proof artifact's graded evals, council scores, and UI screenshots alongside this diff, since none of those artifacts are committed at head.

## Review concerns

### 01 Tighten skill and reference prose (`skill-docs`)

Compresses `SKILL.md` (4,749 to 2,047 words) and its four reference guides under `skills-next/comprehende/` by 58.9% in words while retaining workflow steps, grouping rules, and field contracts. [PR #251](source:s1) notes soft length targets and explicit `pr-comment`, `lookFor`, and six-trigger `attention` rules were kept after stricter caps regressed evals.

Attention (tradeoff):
Compressing `SKILL.md` by 56.9% and four reference docs by 58.9% replaces narrative guidance with dense rules and soft length guides ([PR #251](source:s1)). Tighter prompts cut context cost but leave less room for worked prose if weaker models skim rules; decide whether the reported 14-case eval delta (`13/14` vs `12/14` pass, `38/89` vs `40/89` good) warrants adopting this wording.

[groups/skill-docs.md](groups/skill-docs.md)

### 02 Synced .agents skill copies (`skill-mirrors`)

Exact `pnpm sync:skill` copies of the five docs in `skills-next/comprehende/`; safe to skip after reading `skill-docs`.

[groups/skill-mirrors.md](groups/skill-mirrors.md)

### 03 Adopt culori for theme contrast (`theme-culori`)

Adds runtime dependency `culori` (`^4.0.2`), merges `theme-contrast.ts` into `src/schema/theme.ts` using `culori` color parsing and WCAG math, and updates `scripts/pack-smoke.ts` and the contrast test import. [PR #251](source:s1) chooses `culori` over keeping ~350 lines of hand-rolled CSS Color 4 and WCAG math.

Attention (contract):
`parseCssColor` in `src/schema/theme.ts` now delegates CSS Color 4 parsing and WCAG contrast to new runtime dependency `culori` (`^4.0.2`), relying on regex `NONE_ALPHA` to map `/ none)` to alpha `0` where `culori` returns `undefined`. An edge color string that `culori` parses differently from the old parser shifts whether `checkThemeContrast` checks or flags it `unchecked`, and npm installs now pull `culori` alongside `zod` ([PR #251](source:s1)). Decide whether that dependency and parser shift are acceptable.

[groups/theme-culori.md](groups/theme-culori.md)

### 04 Consolidate schema parsers and metadata (`schema-consolidation`)

Merges `parse.ts` into `review.ts`, `blame-runs.ts` and `buckets.ts` into `hunk-meta.ts`, and `image-diff.ts` into `image.ts`, while tightening schema helpers, skill checkers, and `src/package-root.ts`. Paired schema unit tests update their import paths.

[groups/schema-consolidation.md](groups/schema-consolidation.md)

### 05 Consolidate git diff, blob, and blame (`git-consolidation`)

Merges `name-status.ts` and `quote.ts` into `diff.ts`, `generated.ts`, `lfs.ts`, and `show.ts` into `blob.ts`, and `blame.ts` into `log.ts`, while refactoring the unified diff parser from `FileBuilder` into state helpers. Paired tests update imports and add malformed similarity-index coverage.

Depends on:
- 04 Consolidate schema parsers and metadata (`schema-consolidation`)

[groups/git-consolidation.md](groups/git-consolidation.md)

### 06 Consolidate review coverage and drafts (`review-consolidation`)

Merges `anchors.ts` and `pins.ts` into `coverage.ts`, `size.ts` and `skeleton.ts` into `draft.ts`, and `write.ts` into `load.ts`, while refactoring `batch.ts`, `digest.ts`, `refresh.ts`, and `show.ts` into smaller helpers. Paired review unit and property tests update their imports.

Depends on:
- 04 Consolidate schema parsers and metadata (`schema-consolidation`)
- 05 Consolidate git diff, blob, and blame (`git-consolidation`)

[groups/review-consolidation.md](groups/review-consolidation.md)

### 07 Simplify API, CLI, and HTTP server (`api-cli-server`)

Merges `api/changes.ts` into `api/live.ts`, moves `ApiError` into `api/types.ts`, and simplifies resource rendering, static export, CLI parsing/commands, and HTTP serving. API, CLI, and server tests update moved imports.

Depends on:
- 04 Consolidate schema parsers and metadata (`schema-consolidation`)
- 05 Consolidate git diff, blob, and blame (`git-consolidation`)
- 06 Consolidate review coverage and drafts (`review-consolidation`)

[groups/api-cli-server.md](groups/api-cli-server.md)

### 08 Adopt pngjs and consolidate test repos (`test-pngjs`)

Replaces the manual CRC32/Paeth PNG codec in `src/test/png.ts` with dev-only `pngjs` (`^7.0.0`) pinned to Node's default deflate settings, and merges `image-repo.ts` and `lockfile-repo.ts` into `init-repo.ts`. [PR #251](source:s1) pins `filterType: 0`, `deflateLevel: -1`, and `deflateStrategy: 0` so fixture SHAs and golden screenshots stay byte-identical.

Attention (tradeoff):
`encodePng` in `src/test/png.ts` pins `pngjs` to `{ colorType: 6, filterType: 0, deflateLevel: -1, deflateStrategy: 0 }` so generated fixture PNG bytes match Node's raw `deflateSync` output ([PR #251](source:s1)). Any future `pngjs` change to chunk writing or zlib defaults would alter fixture commit SHAs and golden screenshots; decide whether accepting that dev-dependency coupling beats maintaining the 122-line codec.

Depends on:
- 05 Consolidate git diff, blob, and blame (`git-consolidation`)
- 06 Consolidate review coverage and drafts (`review-consolidation`)

[groups/test-pngjs.md](groups/test-pngjs.md)

### 09 Replace UI providers with ReviewProvider and stores (`ui-state-and-stores`)

Introduces `persistedStore` in `storage.ts` and memoized `ReviewProvider` in `review-ctx.tsx`, consolidating four preference providers and theme/font/markdown-view modules into `theme.ts`, `agent-targets.ts`, and `review-comments.ts`. `main.tsx` drops `ThemeProvider` and `MonoFontProvider`, while `App.tsx` mounts root-only sync effects.

Attention (contract):
`ThemeProvider` and `MonoFontProvider` are deleted from `src/ui/main.tsx` in favor of module-level `persistedStore` singletons and root-only `useSyncThemeEffect`/`useSyncMonoFontEffect` hooks called in `src/ui/App.tsx`. Any standalone UI entry or test that uses `useTheme` or `useMonoFont` without those root effects updates `localStorage` without updating `document.documentElement`, and `persistedStore` caches its initial `localStorage` read for the module's lifetime. Decide whether that lifecycle contract fits every UI entrypoint.

Depends on:
- 04 Consolidate schema parsers and metadata (`schema-consolidation`)

[groups/ui-state-and-stores.md](groups/ui-state-and-stores.md)

### 10 Consolidate UI utility and worker modules (`ui-lib-consolidation`)

Folds single-purpose UI helper modules into their natural homes (`claims.ts`, `focus.ts`, `inline-md.ts`, `image-loader.ts`, `parts.ts`, `viewed-files.ts`, `wait.ts`) and simplifies markdown, pixel-diff, selection, and navigation helpers. Paired UI library tests update their import paths.

Depends on:
- 04 Consolidate schema parsers and metadata (`schema-consolidation`)

[groups/ui-lib-consolidation.md](groups/ui-lib-consolidation.md)

### 11 Simplify UI shell, briefs, and catalogue (`ui-chrome-and-catalogue`)

Adds a `Tip` tooltip wrapper in `ui/tooltip.tsx`, migrates shell, navigation, overview, brief, and comment components onto `useReview`, and folds small companion files (`GroupNav`, `FilePeek`, `LookForList`, `QuestionList`, `SourceCite`, `CommentsSheet`, `Kbd`, `SourceList.module.css`) into their parents. Updates the UI catalogue to match.

Depends on:
- 09 Replace UI providers with ReviewProvider and stores (`ui-state-and-stores`)
- 10 Consolidate UI utility and worker modules (`ui-lib-consolidation`)

[groups/ui-chrome-and-catalogue.md](groups/ui-chrome-and-catalogue.md)

### 12 Simplify diff, media, and pin views (`ui-diff-views`)

Consolidates `CommentPin` and `FocusBar` into `NotePin.tsx`, inlines `markdown-rows.ts` into `MarkdownDiff.tsx` and `ImageDiff.module.css` into `ImageDiff.tsx`, and wires `HunkView` and `Inspector` to `useReview`. `PierreDiff.tsx` wraps `PierreFile` directly in `memo` and updates consolidated imports.

Depends on:
- 09 Replace UI providers with ReviewProvider and stores (`ui-state-and-stores`)
- 10 Consolidate UI utility and worker modules (`ui-lib-consolidation`)
- 11 Simplify UI shell, briefs, and catalogue (`ui-chrome-and-catalogue`)

[groups/ui-diff-views.md](groups/ui-diff-views.md)

### 13 Regenerated JSON Schema and pure move (`generated-and-moves`)

Safe to skip: contains `src/schema/review.schema.json` regenerated from tightened Zod descriptions in `src/schema/review.ts` (matching head), its two identical synced copies, and deleted `src/api/error.ts` whose `ApiError` class moved verbatim into `src/api/types.ts`.

[groups/generated-and-moves.md](groups/generated-and-moves.md)