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

Review concern 02 of 05: Collapsible disclosures and HoverCard citations (`collapsible-disclosures`)

The what:

Replaces manual `useId`/`aria-controls` disclosure state with `Collapsible` across sources, questions, and Overview attention previews, and moves `SourceCite` from `Tooltip` to `HoverCard`.

Depends on:
- 01 Shadcn v4 primitives and Radix unification (`shadcn-v4-primitives`)

Hunk refs for this concern:
- src/ui/components/Kicker.tsx
- src/ui/components/Attention.tsx
- src/ui/components/Overview.tsx
- src/ui/components/SourceList.tsx
- src/ui/components/QuestionList.tsx
- src/ui/components/SourceCite.tsx