Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 83108ffba0a5de51932e747fd42ce701235a5393` and `git rev-parse --verify 11ad320553faf05775a8c3ef2c6e5df88e91c717` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 83108ffba0a5de51932e747fd42ce701235a5393 11ad320553faf05775a8c3ef2c6e5df88e91c717 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  83108ffba0a5de51932e747fd42ce701235a5393

head               11ad320553faf05775a8c3ef2c6e5df88e91c717

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 83108ffba0a5de51932e747fd42ce701235a5393 11ad320553faf05775a8c3ef2c6e5df88e91c717

Review concern 01 of 03: Enforce lowercase slug group ids in schema (`schema-slug-contract`)

The what:

Adds `GROUP_ID_PATTERN`, `WINDOWS_RESERVED_GROUP_ID_PATTERN`, and `isSafeGroupId` in `types.ts`, validates `group.id` in `review.ts`, and adds behavioral tests for valid slugs, bad formats, and Windows reserved names.

Attention (contract):
Enforcing the slug pattern in `groupSchema` is a breaking change for any older `review.json` with uppercase, spaced, or punctuated group ids: `validate`, `serve`, `refresh`, and `export` now reject them until renamed. Keeping the Windows reserved-name check in Zod `.refine` (not in the JSON Schema `pattern`) keeps the emitted regex lookahead-free and preserves a distinct error message.

Hunk refs for this concern:
- src/schema/types.ts
- src/schema/review.ts
- src/schema/parse.test.ts