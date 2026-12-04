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

Review concern 01 of 06: Comment model and prompt (`model`)

The what:

`review-comments.ts` defines line and text targets and builds the prompt, and `ReviewCommentsProvider` keeps the list in `localStorage` for the whole app.

Attention (product):
Comments are stored under `comprehende.comments.<base>.<head>`, like the viewed marks. After new commits and a refresh, the review reads a new key, so the earlier comments no longer show, though they stay in `localStorage`. Decide whether losing them from view on each push is acceptable.

Hunk refs for this concern:
- src/ui/lib/review-comments.ts
- src/ui/lib/review-comments.test.ts
- src/ui/lib/ReviewCommentsProvider.tsx
- src/api/agent-md.ts
- src/ui/App.tsx