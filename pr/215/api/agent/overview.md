Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify b01fd10e0eeb45ecd4e74f618ae8e760ce360207` and `git rev-parse --verify 4436c6c6be2a104cc26b93158e87f06e64d03c21` in this repository.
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

base (merge-base)  b01fd10e0eeb45ecd4e74f618ae8e760ce360207

head               4436c6c6be2a104cc26b93158e87f06e64d03c21

Named refs at pin: b01fd10e0eeb45ecd4e74f618ae8e760ce360207 ... origin/t3/review-comments-to-agent

Read the diff:

git diff --find-renames b01fd10e0eeb45ecd4e74f618ae8e760ce360207 4436c6c6be2a104cc26b93158e87f06e64d03c21

Commits:
- 4436c6c6 Comments: 16px composer text unless a mouse is the pointer; no save hint on phones
- 23776fc0 Comments: 16px composer text on touch screens so iOS Safari does not zoom
- 48dc7bdb Comments: match text comments by quote; save and cancel keys work in Preview
- 6b858b8b Comments: base path on renamed files, show in rendered Markdown, empty sheet
- 3fbab8e2 AskAgent: aria-label from the label table
- 07dae5e6 UI: collect review comments and send them to an agent as one prompt

Sources:
- ticket #214
  https://github.com/matemolnar8/comprehende/issues/214
- pr PR #215 Comments in the review UI, sent as one agent prompt.
  https://github.com/matemolnar8/comprehende/pull/215

The title:

Comment on lines, risks and notes, then send every comment to your agent

The why:

[#214](source:s1) asks to comment on lines and on generated risks, notes, whys and whats, then hand the comments to an agent, since Comprehende does no forge work.

The what (medium):

The review UI collects your comments in the browser and sends them to a coding agent as one prompt.

Things to check:
- [#214](source:s1) asks for a mini Markdown composer. The composer has Write and Preview, plus Bold, Code and Link buttons, but Preview renders paragraphs with inline marks only: a list or a fenced code block shows as plain text. The prompt carries the raw Markdown, so the agent still reads it.

## Review concerns

### 01 Comment model and prompt (`model`)

`review-comments.ts` defines line and text targets and builds the prompt, and `ReviewCommentsProvider` keeps the list in `localStorage` for the whole app.

Attention (product):
Comments are stored under `comprehende.comments.<base>.<head>`, like the viewed marks. After new commits and a refresh, the review reads a new key, so the earlier comments no longer show, though they stay in `localStorage`. Decide whether losing them from view on each push is acceptable.

[groups/model.md](groups/model.md)

### 02 Composer and comment cards (`composer`)

`YourComments.tsx` holds the Markdown composer, the editable comment card, the thread, and `useTextComments` for text the review wrote.

Depends on:
- 01 Comment model and prompt (`model`)

[groups/composer.md](groups/composer.md)

### 03 Line comments in diffs (`lines`)

Pierre's gutter `+` opens a draft under the selected lines in `PierreFileDiff`, and the rendered Markdown view shows the saved comments on their blocks.

Attention (tradeoff):
Pierre's `+` grows its current selection, so `PierreFileDiff` passes the open draft's lines as `selectedLines` and clears them when the draft closes. Without that, a second `+` reopened the first line. The cost: while a draft is open, a `+` elsewhere in that file reopens the same draft instead of starting a new one.

Depends on:
- 01 Comment model and prompt (`model`)
- 02 Composer and comment cards (`composer`)

[groups/lines.md](groups/lines.md)

### 04 Comments on generated text (`text`)

A comment button sits beside each why, what, attention, agent note and thing to check, and a comment shows under text equal to its quote.

Depends on:
- 02 Composer and comment cards (`composer`)

[groups/text.md](groups/text.md)

### 05 Comments sheet and Send to agent (`send`)

The header's comments button opens a sheet with the list, the prompt, and Send to agent, which reuses `AskAgent` and its targets.

Attention (product):
The prompt tells the agent to fix the comments if the change is the user's, and otherwise to show them and then post them where the change is under review. The agent decides ownership itself, from the pin and the forge it finds. Decide whether that single prompt is right, or whether the sheet should ask fix or post.

Depends on:
- 01 Comment model and prompt (`model`)

[groups/send.md](groups/send.md)

### 06 README and screenshot scenes (`docs`)

The README explains commenting and sending, and `ui-screenshots.ts` adds three scenes that drive the real UI to add comments.

Depends on:
- 03 Line comments in diffs (`lines`)
- 04 Comments on generated text (`text`)
- 05 Comments sheet and Send to agent (`send`)

[groups/docs.md](groups/docs.md)