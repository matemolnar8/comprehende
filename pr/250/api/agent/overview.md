Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 94302a3fd4a6fcdde1d3bec4733c9fa3885917c1` and `git rev-parse --verify 91028a009f08a7e732929ee47a9a7957236a4eeb` in this repository.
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

base (merge-base)  94302a3fd4a6fcdde1d3bec4733c9fa3885917c1

head               91028a009f08a7e732929ee47a9a7957236a4eeb

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 94302a3fd4a6fcdde1d3bec4733c9fa3885917c1 91028a009f08a7e732929ee47a9a7957236a4eeb

Commits:
- 91028a00 chore(ui): upgrade shadcn components to v4 and replace hand-rolled primitives

Sources:
- pr PR #250 Upgrades shadcn to v4, adopts eight primitives, and keeps upstream styling.
  https://github.com/matemolnar8/comprehende/pull/250

The title:

Upgrade shadcn components to v4 and replace hand-rolled primitives

The why:

Consolidates six separate Radix packages onto radix-ui and replaces hand-rolled controls with upstream shadcn primitives as described in [PR #250](source:s1).

The what (medium):

Upgrades the seven existing shadcn components to new-york-v4 on unified radix-ui, adds eight shadcn primitives to replace hand-rolled UI controls, fixes narrow-brief comment shortcut overflow, and updates visual goldens.

## Review concerns

### 01 Shadcn v4 primitives and Radix unification (`shadcn-v4-primitives`)

Replaces six `@radix-ui/react-*` devDependencies with `radix-ui`, upgrades the seven existing `src/ui/components/ui/` primitives to `new-york-v4`, and adds eight new primitives plus catalogue updates.

Attention (product):
All upstream shadcn v4 visual defaults are kept across the app: `Button` `size="sm"` grows from 12px to 14px, `ResizableHandle` displays a permanent grip pill on a 1px divider, `Sheet` uses `bg-background`, `bg-black/50` overlay, and `font-semibold` titles, default `Badge` becomes pill-shaped, and `Tooltip` adds an arrow caret. Confirm these kept defaults match your taste before merging.

[groups/shadcn-v4-primitives.md](groups/shadcn-v4-primitives.md)

### 02 Collapsible disclosures and HoverCard citations (`collapsible-disclosures`)

Replaces manual `useId`/`aria-controls` disclosure state with `Collapsible` across sources, questions, and Overview attention previews, and moves `SourceCite` from `Tooltip` to `HoverCard`.

Depends on:
- 01 Shadcn v4 primitives and Radix unification (`shadcn-v4-primitives`)

[groups/collapsible-disclosures.md](groups/collapsible-disclosures.md)

### 03 Comments sheet, composer overflow fix, and UI tests (`comments-and-composer`)

Replaces `window.confirm` with `AlertDialog` in `CommentsSheet`, adopts `Textarea`, `KbdGroup`, and `flex-wrap` footer layout in `CommentComposer` to eliminate narrow-brief shortcut overflow, and covers both in `e2e/ui.spec.ts`.

Depends on:
- 01 Shadcn v4 primitives and Radix unification (`shadcn-v4-primitives`)
- 02 Collapsible disclosures and HoverCard citations (`collapsible-disclosures`)

[groups/comments-and-composer.md](groups/comments-and-composer.md)

### 04 Adopt shadcn primitives across review chrome (`chrome-adoptions`)

Swaps remaining hand-rolled chrome controls in headers, menus, diff cards, inspector, and pins onto `ButtonGroup`, `Toggle`, `Progress`, `Separator`, `Badge`, `KbdGroup`, `Button` `xs`/`icon-xs`, and `DropdownMenuShortcut`.

Depends on:
- 01 Shadcn v4 primitives and Radix unification (`shadcn-v4-primitives`)

[groups/chrome-adoptions.md](groups/chrome-adoptions.md)

### 05 Updated Playwright visual goldens (`visual-goldens`)

Regenerates all eight Playwright screenshot baselines under `e2e/__screenshots__/` for the kept shadcn v4 visual changes; safe to skim alongside the before/after artifact.

Depends on:
- 01 Shadcn v4 primitives and Radix unification (`shadcn-v4-primitives`)
- 03 Comments sheet, composer overflow fix, and UI tests (`comments-and-composer`)
- 04 Adopt shadcn primitives across review chrome (`chrome-adoptions`)

[groups/visual-goldens.md](groups/visual-goldens.md)