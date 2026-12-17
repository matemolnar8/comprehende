Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 48139876b4b575d08688c0b0eb621d124ffc153a` and `git rev-parse --verify e19d671fe9e68aa7e7ee892a6a9ad159d40eecec` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 48139876b4b575d08688c0b0eb621d124ffc153a e19d671fe9e68aa7e7ee892a6a9ad159d40eecec -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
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

Review concern 10 of 13: Consolidate UI utility and worker modules (`ui-lib-consolidation`)

Part: Codebase

The what:

Folds single-purpose UI helper modules into their natural homes (`claims.ts`, `focus.ts`, `inline-md.ts`, `image-loader.ts`, `parts.ts`, `viewed-files.ts`, `wait.ts`) and simplifies markdown, pixel-diff, selection, and navigation helpers. Paired UI library tests update their import paths.

Depends on:
- 04 Consolidate schema parsers and metadata (`schema-consolidation`)

Hunk refs for this concern:
- src/ui/lib/claims.ts
- src/ui/lib/use-claim-focus.ts
- src/ui/lib/copy-text.ts
- src/ui/lib/file-nav.ts
- src/ui/lib/focus.ts
- src/ui/lib/hunk-gaps.ts
- src/ui/lib/focus.test.ts
- src/ui/lib/focus-markdown.pbt.test.ts
- src/ui/lib/group-files.ts
- src/ui/lib/inline-md.ts
- src/ui/lib/hyphen-runs.ts
- src/ui/lib/hyphen-runs.test.ts
- src/ui/lib/image-loader.ts
- src/ui/lib/image-stage.ts
- src/ui/lib/image-stage.test.ts
- src/ui/lib/near-viewport.ts
- src/ui/lib/pixel-diff.ts
- src/ui/lib/pixel-diff.worker.ts
- src/ui/lib/markdown-diff.ts
- src/ui/lib/markdown-rows.ts
- src/ui/lib/markdown.worker.ts
- src/ui/lib/motion.ts
- src/ui/lib/narrow.ts
- src/ui/lib/parts.ts
- src/ui/lib/story-nav.ts
- src/ui/lib/story-nav.test.ts
- src/ui/lib/viewed-files.ts
- src/ui/lib/reading-progress.ts
- src/ui/lib/reading-progress.test.ts
- src/ui/lib/use-viewed-files.ts
- src/ui/lib/relocation.ts
- src/ui/lib/selection.ts
- src/ui/lib/source-display.ts
- src/ui/lib/wait.ts
- src/ui/lib/use-delayed-flag.ts