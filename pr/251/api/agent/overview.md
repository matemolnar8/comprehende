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

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 48139876b4b575d08688c0b0eb621d124ffc153a e19d671fe9e68aa7e7ee892a6a9ad159d40eecec

Commits:
- e19d671f refactor: halve skill prose and simplify codebase with culori, pngjs, and ReviewProvider

The title:

Halve skill prose and simplify codebase while improving readability

The what (large):

Cuts the comprehende skill prose by over half with no graded eval loss, and simplifies the codebase by 3,511 lines and 50 files using culori, pngjs, ReviewProvider, and cohesive module boundaries.

## Review concerns

### 01 Halved skill and reference prose (`skill-prose`)

Compresses SKILL.md by 56.9% in words (49.8% in bytes) and all five hand-written skill docs by 58.9% in words (50.3% in bytes) while keeping soft length guides, explicit pr-comment pinning, old-vs-new lookFor checks, and all six attention triggers.

Attention (tradeoff):
Keeping soft usual word guides instead of hard caps and retaining explicit pr-comment, lookFor, and attention rules avoids the -19 pp must regression seen in an earlier tighter draft. In 14-case graded evals against main, this version reaches 13/14 pass (vs 12/14), 44/52 must (vs 43/52), and 1/71 mustNot (vs 3/71).

[groups/skill-prose.md](groups/skill-prose.md)

### 02 Synced .agents skill copies (`skill-synced-copies`)

Safe to skip: exact output of pnpm sync:skill copying skills-next/comprehende/ into .agents/skills/comprehende/ (verified by pnpm check:skill).

[groups/skill-synced-copies.md](groups/skill-synced-copies.md)

### 03 Adopt culori and pngjs codecs (`culori-pngjs-deps`)

Replaces hand-rolled CSS Color 4 and WCAG luminance math in src/schema/theme.ts with culori, and replaces the hand-rolled PNG CRC32/Paeth codec in src/test/png.ts with pngjs.

Attention (contract):
Adds culori (^4.0.2) as a runtime dependency alongside zod in package.json and updates scripts/pack-smoke.ts accordingly; pngjs (^7.0.0) stays dev-only. In theme.ts, NONE_ALPHA explicitly maps CSS Color 4 `/ none` alpha to 0 because culori otherwise defaults it to 1, and png.ts pins zlib deflate defaults so fixture commit SHAs and golden screenshots stay byte-identical.

[groups/culori-pngjs-deps.md](groups/culori-pngjs-deps.md)

### 04 Schema consolidation and types (`schema-layer`)

Keeps src/schema/types.ts to pure types and constants, moves runtime helpers into cohesive image.ts, lockfile.ts, and hunk-meta.ts modules, and folds parse.ts into review.ts.

Depends on:
- 03 Adopt culori and pngjs codecs (`culori-pngjs-deps`)

[groups/schema-layer.md](groups/schema-layer.md)

### 05 Generated review JSON schema (`schema-generated`)

Safe to skip: output of pnpm generate:schema and pnpm sync:skill matching src/schema/review.ts at head (identical validation semantics).

[groups/schema-generated.md](groups/schema-generated.md)

### 06 Git parsing and repo helpers (`git-layer`)

Simplifies git diff, blob, log, moved-line, exec, and repo modules by folding small single-purpose files into their parent modules while keeping repo.ts separate and preserving all git workarounds.

[groups/git-layer.md](groups/git-layer.md)

### 07 Review digest, show, batch, and refresh (`review-layer`)

Consolidates anchor/pin helpers into coverage.ts and size/skeleton/write helpers into draft.ts and load.ts while keeping digest.ts, show.ts, batch.ts, and refresh.ts cleanly separated.

Depends on:
- 04 Schema consolidation and types (`schema-layer`)
- 06 Git parsing and repo helpers (`git-layer`)

[groups/review-layer.md](groups/review-layer.md)

### 08 API, CLI, HTTP server, and test repos (`api-cli-server`)

Simplifies API payload assembly, table-driven CLI argument parsing, loopback HTTP serving, and fixture repo builders while keeping all CLI flags, payloads, and exit codes unchanged.

Depends on:
- 07 Review digest, show, batch, and refresh (`review-layer`)

[groups/api-cli-server.md](groups/api-cli-server.md)

### 09 UI context, stores, and navigation libs (`ui-state-stores`)

Introduces memoized ReviewProvider to remove deep prop drilling, unifies persisted/matchMedia stores with root-only theme and mono-font effects, and keeps focused utility modules separate.

Attention (tradeoff):
Replaces four nested React context providers (Theme, MonoFont, AgentTarget, ReviewComments) with shared external stores backed by localStorage and a single shared matchMedia subscription, syncing documentElement attributes once via root hooks in App.tsx. Consumers subscribe directly without redundant listeners per diff card.

Depends on:
- 08 API, CLI, HTTP server, and test repos (`api-cli-server`)

[groups/ui-state-stores.md](groups/ui-state-stores.md)

### 10 Pierre, Markdown, and image diff engines (`ui-diff-engines`)

Removes the redundant StableFileDiff wrapper in PierreDiff.tsx and consolidates hunk-gap, image-stage/pixel-diff, and markdown-rows helpers while preserving formatted shadow-DOM CSS and why-comments.

Depends on:
- 09 UI context, stores, and navigation libs (`ui-state-stores`)

[groups/ui-diff-engines.md](groups/ui-diff-engines.md)

### 11 UI components and catalogue (`ui-components`)

Wires App, MobileShell, ReviewStage, and review panels to useReview(), simplifies JSX helpers and component clustering, and preserves all individual shadcn v4 primitives and visual output.

Depends on:
- 10 Pierre, Markdown, and image diff engines (`ui-diff-engines`)

[groups/ui-components.md](groups/ui-components.md)