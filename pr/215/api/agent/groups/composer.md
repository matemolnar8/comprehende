Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify b01fd10e0eeb45ecd4e74f618ae8e760ce360207` and `git rev-parse --verify 23776fc0821db1e3ef1e13bcfb53257d07cc6b76` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames b01fd10e0eeb45ecd4e74f618ae8e760ce360207 23776fc0821db1e3ef1e13bcfb53257d07cc6b76 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  b01fd10e0eeb45ecd4e74f618ae8e760ce360207

head               23776fc0821db1e3ef1e13bcfb53257d07cc6b76

Named refs at pin: b01fd10e0eeb45ecd4e74f618ae8e760ce360207 ... origin/t3/review-comments-to-agent

Read the diff:

git diff --find-renames b01fd10e0eeb45ecd4e74f618ae8e760ce360207 23776fc0821db1e3ef1e13bcfb53257d07cc6b76

Review concern 02 of 06: Composer and comment cards (`composer`)

The what:

`YourComments.tsx` holds the Markdown composer, the editable comment card, the thread, and `useTextComments` for text the review wrote.

Depends on:
- 01 Comment model and prompt (`model`)

Hunk refs for this concern:
- src/ui/components/YourComments.tsx
- src/ui/components/CommentPin.tsx