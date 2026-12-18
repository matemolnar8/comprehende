Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 0d1f754c79b85a2a9b96a1b0b23a5b8cbcb21c0c` and `git rev-parse --verify ce4a1e031f5ccf40ad72182a9ea78e6d058e60be` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 0d1f754c79b85a2a9b96a1b0b23a5b8cbcb21c0c ce4a1e031f5ccf40ad72182a9ea78e6d058e60be -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  0d1f754c79b85a2a9b96a1b0b23a5b8cbcb21c0c

head               ce4a1e031f5ccf40ad72182a9ea78e6d058e60be

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 0d1f754c79b85a2a9b96a1b0b23a5b8cbcb21c0c ce4a1e031f5ccf40ad72182a9ea78e6d058e60be

Review concern 03 of 04: Rendered Markdown commenting UI (`rendered-markdown-ui`)

The what:

Adds gutter `+` buttons with Shift+click range extension to rendered Markdown blocks, row-by-row commenting and inline threads to GFM tables, and line-by-line commenting inside code blocks while keeping read-only `MarkdownFile` unchanged.

Attention (tradeoff):
Soft-wrapped paragraphs, setext headings, and multi-line HTML blocks map to their full `[unit.start, unit.end]` span, while code block fences stay Source-view-only and unchanged code lines or table rows beyond git's 3 context lines remain commentable on their true source line (showing in Source view once context is expanded). Decide whether these compromises match the expected review workflow from [#255](source:s1).

Depends on:
- 01 Markdown source-line mapping and pin partitioning (`source-line-mapping`)
- 02 Shared hunk anchoring, snippet commenting, and line labels (`comment-anchoring-and-snippets`)

Hunk refs for this concern:
- src/ui/components/MarkdownDiff.tsx
- src/ui/components/MarkdownDiff.module.css