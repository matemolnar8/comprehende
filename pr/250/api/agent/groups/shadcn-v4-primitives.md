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

Review concern 01 of 05: Shadcn v4 primitives and Radix unification (`shadcn-v4-primitives`)

The what:

Replaces six `@radix-ui/react-*` devDependencies with `radix-ui`, upgrades the seven existing `src/ui/components/ui/` primitives to `new-york-v4`, and adds eight new primitives plus catalogue updates.

Attention (product):
All upstream shadcn v4 visual defaults are kept across the app: `Button` `size="sm"` grows from 12px to 14px, `ResizableHandle` displays a permanent grip pill on a 1px divider, `Sheet` uses `bg-background`, `bg-black/50` overlay, and `font-semibold` titles, default `Badge` becomes pill-shaped, and `Tooltip` adds an arrow caret. Confirm these kept defaults match your taste before merging.

Hunk refs for this concern:
- package.json
- src/ui/App.tsx
- src/ui/components/MobileShell.tsx
- src/ui/catalogue/CatalogueApp.tsx
- src/ui/catalogue/entries.ts
- src/ui/components/ui/alert-dialog.tsx
- src/ui/components/ui/badge.tsx
- src/ui/components/ui/button-group.tsx
- src/ui/components/ui/button.tsx
- src/ui/components/ui/collapsible.tsx
- src/ui/components/ui/dropdown-menu.tsx
- src/ui/components/ui/hover-card.tsx
- src/ui/components/ui/kbd.tsx
- src/ui/components/ui/progress.tsx
- src/ui/components/ui/resizable.tsx
- src/ui/components/ui/separator.tsx
- src/ui/components/ui/sheet.tsx
- src/ui/components/ui/textarea.tsx
- src/ui/components/ui/toggle.tsx
- src/ui/components/ui/tooltip.tsx