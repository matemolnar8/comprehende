Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 0d1f754c79b85a2a9b96a1b0b23a5b8cbcb21c0c` and `git rev-parse --verify eaf2cd21eebcf3f3023b06cc2c2b8cb03acc0013` in this repository.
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

base (merge-base)  0d1f754c79b85a2a9b96a1b0b23a5b8cbcb21c0c

head               eaf2cd21eebcf3f3023b06cc2c2b8cb03acc0013

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 0d1f754c79b85a2a9b96a1b0b23a5b8cbcb21c0c eaf2cd21eebcf3f3023b06cc2c2b8cb03acc0013

Commits:
- eaf2cd21 fix(ui): preserve draft text on Shift+click and share draft across focus slices
- ce4a1e03 feat(ui): allow commenting on rendered markdown diffs

Sources:
- ticket #255 Comment line by line on rendered Markdown diffs (tables, lists, etc.) with a reasonable compromise for non-line-mapped elements.
  https://github.com/matemolnar8/comprehende/issues/255

The title:

Allow commenting on rendered markdown diffs

The why:

[#255](source:s1) asks to leave line comments directly in rendered Markdown diffs instead of switching to Source view, mapping elements like tables and lists back to source lines with a clear compromise where a 1:1 line mapping does not hold.

The what (medium):

Adds source-line commenting to rendered Markdown diffs for blocks, lists, GFM table rows, and code block lines, keeping every comment consistent with Source view targets.

## Review concerns

### 01 Markdown source-line mapping and pin partitioning (`source-line-mapping`)

Captures GFM table row lines and code block content start lines in `markdownUnits`, and adds pure helpers to map targets, table-row pins, code-body pins, and focus-cut ownership.

[groups/source-line-mapping.md](groups/source-line-mapping.md)

### 02 Shared hunk anchoring, snippet commenting, and line labels (`comment-anchoring-and-snippets`)

Unifies Pierre row annotations across `PierreFileDiff` and Markdown code snippets, anchors long rendered-block comments inside visible hunks in Source view, and adds source-line labels to comment cards and composers.

Attention (contract):
`PierreFileDiff` now anchors any comment whose `[start, end]` overlaps a shown hunk onto the last visible line inside `[start, end]` via `anchorLineInHunks` (and skips non-owning sibling focus cuts via `siblingPatches`). For a 10-line wrapped paragraph edited on line 2 (hunk `1..5`), the stored target stays `lines 1–10` and renders on line 5 in Source view rather than disappearing until context is expanded. Decide whether clamping overlapping ranges to the hunk edge is the right Source-view contract.

Depends on:
- 01 Markdown source-line mapping and pin partitioning (`source-line-mapping`)

[groups/comment-anchoring-and-snippets.md](groups/comment-anchoring-and-snippets.md)

### 03 Rendered Markdown commenting UI (`rendered-markdown-ui`)

Adds gutter `+` buttons with Shift+click range extension to rendered Markdown blocks, row-by-row commenting and inline threads to GFM tables, and line-by-line commenting inside code blocks while keeping read-only `MarkdownFile` unchanged.

Attention (tradeoff):
Soft-wrapped paragraphs, setext headings, and multi-line HTML blocks map to their full `[unit.start, unit.end]` span, while code block fences stay Source-view-only and unchanged code lines or table rows beyond git's 3 context lines remain commentable on their true source line (showing in Source view once context is expanded). Decide whether these compromises match the expected review workflow from [#255](source:s1).

Depends on:
- 01 Markdown source-line mapping and pin partitioning (`source-line-mapping`)
- 02 Shared hunk anchoring, snippet commenting, and line labels (`comment-anchoring-and-snippets`)

[groups/rendered-markdown-ui.md](groups/rendered-markdown-ui.md)

### 04 Playwright coverage for rendered Markdown commenting (`e2e-rendered-comments`)

Adds end-to-end browser specs exercising blocks, lists, GFM table rows, delimiter-row pins, changed and added code blocks, long-paragraph hunk anchoring, Shift+click ranges, Split view, keyboard focus, Source-view round-trips, and phone touch layout.

Depends on:
- 03 Rendered Markdown commenting UI (`rendered-markdown-ui`)

[groups/e2e-rendered-comments.md](groups/e2e-rendered-comments.md)