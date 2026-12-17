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

Review concern 12 of 13: Simplify diff, media, and pin views (`ui-diff-views`)

Part: Codebase

The what:

Consolidates `CommentPin` and `FocusBar` into `NotePin.tsx`, inlines `markdown-rows.ts` into `MarkdownDiff.tsx` and `ImageDiff.module.css` into `ImageDiff.tsx`, and wires `HunkView` and `Inspector` to `useReview`. `PierreDiff.tsx` wraps `PierreFile` directly in `memo` and updates consolidated imports.

Depends on:
- 09 Replace UI providers with ReviewProvider and stores (`ui-state-and-stores`)
- 10 Consolidate UI utility and worker modules (`ui-lib-consolidation`)
- 11 Simplify UI shell, briefs, and catalogue (`ui-chrome-and-catalogue`)

Hunk refs for this concern:
- src/ui/PierreDiff.tsx
- src/ui/components/NotePin.tsx
- src/ui/components/CommentPin.tsx
- src/ui/components/FocusBar.tsx
- src/ui/components/HunkView.tsx
- src/ui/components/ImageDiff.tsx
- src/ui/components/ImageDiff.module.css
- src/ui/components/MarkdownDiff.tsx
- src/ui/components/Inspector.tsx