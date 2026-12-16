Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 94302a3fd4a6fcdde1d3bec4733c9fa3885917c1` and `git rev-parse --verify 91028a009f08a7e732929ee47a9a7957236a4eeb` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 94302a3fd4a6fcdde1d3bec4733c9fa3885917c1 91028a009f08a7e732929ee47a9a7957236a4eeb -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  94302a3fd4a6fcdde1d3bec4733c9fa3885917c1

head               91028a009f08a7e732929ee47a9a7957236a4eeb

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 94302a3fd4a6fcdde1d3bec4733c9fa3885917c1 91028a009f08a7e732929ee47a9a7957236a4eeb

Review concern 04 of 05: Adopt shadcn primitives across review chrome (`chrome-adoptions`)

The what:

Swaps remaining hand-rolled chrome controls in headers, menus, diff cards, inspector, and pins onto `ButtonGroup`, `Toggle`, `Progress`, `Separator`, `Badge`, `KbdGroup`, `Button` `xs`/`icon-xs`, and `DropdownMenuShortcut`.

Depends on:
- 01 Shadcn v4 primitives and Radix unification (`shadcn-v4-primitives`)

Hunk refs for this concern:
- src/ui/components/AskAgent.tsx
- src/ui/components/Header.tsx
- src/ui/components/DisplayMenu.tsx
- src/ui/components/FileNav.tsx
- src/ui/components/HunkView.tsx
- src/ui/components/Inspector.tsx
- src/ui/components/Kbd.tsx
- src/ui/components/NotePin.tsx
- src/ui/components/ReadingMark.tsx