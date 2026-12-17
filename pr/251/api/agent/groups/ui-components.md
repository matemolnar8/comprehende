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

Review concern 11 of 11: UI components and catalogue (`ui-components`)

Part: codebase

The what:

Wires App, MobileShell, ReviewStage, and review panels to useReview(), simplifies JSX helpers and component clustering, and preserves all individual shadcn v4 primitives and visual output.

Depends on:
- 10 Pierre, Markdown, and image diff engines (`ui-diff-engines`)

Hunk refs for this concern:
- src/ui/App.tsx
- src/ui/catalogue/CatalogueApp.tsx
- src/ui/catalogue/entries.ts
- src/ui/components/AskAgent.tsx
- src/ui/components/Attention.tsx
- src/ui/components/Changes.tsx
- src/ui/components/CommentPin.tsx
- src/ui/components/CommentsSheet.tsx
- src/ui/components/DisplayMenu.tsx
- src/ui/components/FileNav.tsx
- src/ui/components/FilePeek.tsx
- src/ui/components/FocusBar.tsx
- src/ui/components/Group.tsx
- src/ui/components/GroupBrief.tsx
- src/ui/components/GroupNav.tsx
- src/ui/components/Header.tsx
- src/ui/components/HunkView.tsx
- src/ui/components/ImageDiff.module.css
- src/ui/components/ImageDiff.tsx
- src/ui/components/InlineMd.tsx
- src/ui/components/Inspector.tsx
- src/ui/components/Kbd.tsx
- src/ui/components/Kicker.tsx
- src/ui/components/Logo.tsx
- src/ui/components/LookForList.tsx
- src/ui/components/MarkdownDiff.tsx
- src/ui/components/MobileShell.tsx
- src/ui/components/NotePin.tsx
- src/ui/components/Overview.tsx
- src/ui/components/QuestionList.tsx
- src/ui/components/ReadingMark.tsx
- src/ui/components/ReviewStage.tsx
- src/ui/components/Sidebar.tsx
- src/ui/components/SourceCite.tsx
- src/ui/components/SourceList.module.css
- src/ui/components/SourceList.tsx
- src/ui/components/ViewedToggle.tsx
- src/ui/components/WaitMark.tsx
- src/ui/components/YourComments.tsx
- src/ui/components/ui/segmented.tsx
- src/ui/components/ui/sheet.tsx
- src/ui/components/ui/tooltip.tsx