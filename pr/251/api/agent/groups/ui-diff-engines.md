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

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 48139876b4b575d08688c0b0eb621d124ffc153a e19d671fe9e68aa7e7ee892a6a9ad159d40eecec

Review concern 10 of 11: Pierre, Markdown, and image diff engines (`ui-diff-engines`)

Part: codebase

The what:

Removes the redundant StableFileDiff wrapper in PierreDiff.tsx and consolidates hunk-gap, image-stage/pixel-diff, and markdown-rows helpers while preserving formatted shadow-DOM CSS and why-comments.

Depends on:
- 09 UI context, stores, and navigation libs (`ui-state-stores`)

Hunk refs for this concern:
- src/ui/PierreDiff.tsx
- src/ui/lib/focus.ts
- src/ui/lib/focus.test.ts
- src/ui/lib/focus-markdown.pbt.test.ts
- src/ui/lib/hunk-gaps.ts
- src/ui/lib/group-files.ts
- src/ui/lib/relocation.ts
- src/ui/lib/file-nav.ts
- src/ui/lib/image-loader.ts
- src/ui/lib/image-stage.ts
- src/ui/lib/image-stage.test.ts
- src/ui/lib/near-viewport.ts
- src/ui/lib/pixel-diff.ts
- src/ui/lib/pixel-diff.worker.ts
- src/ui/lib/markdown-diff.ts
- src/ui/lib/markdown-rows.ts
- src/ui/lib/markdown.worker.ts