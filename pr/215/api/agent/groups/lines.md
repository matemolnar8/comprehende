Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify b01fd10e0eeb45ecd4e74f618ae8e760ce360207` and `git rev-parse --verify 48dc7bdb071186f3bad949c6dab4a7c192e9882e` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames b01fd10e0eeb45ecd4e74f618ae8e760ce360207 48dc7bdb071186f3bad949c6dab4a7c192e9882e -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  b01fd10e0eeb45ecd4e74f618ae8e760ce360207

head               48dc7bdb071186f3bad949c6dab4a7c192e9882e

Named refs at pin: b01fd10e0eeb45ecd4e74f618ae8e760ce360207 ... origin/t3/review-comments-to-agent

Read the diff:

git diff --find-renames b01fd10e0eeb45ecd4e74f618ae8e760ce360207 48dc7bdb071186f3bad949c6dab4a7c192e9882e

Review concern 03 of 06: Line comments in diffs (`lines`)

The what:

Pierre's gutter `+` opens a draft under the selected lines in `PierreFileDiff`, and the rendered Markdown view shows the saved comments on their blocks.

Attention (tradeoff):
Pierre's `+` grows its current selection, so `PierreFileDiff` passes the open draft's lines as `selectedLines` and clears them when the draft closes. Without that, a second `+` reopened the first line. The cost: while a draft is open, a `+` elsewhere in that file reopens the same draft instead of starting a new one.

Depends on:
- 01 Comment model and prompt (`model`)
- 02 Composer and comment cards (`composer`)

Hunk refs for this concern:
- src/ui/PierreDiff.tsx
- src/ui/components/HunkView.tsx
- src/ui/lib/markdown-diff.ts
- src/ui/components/MarkdownDiff.tsx