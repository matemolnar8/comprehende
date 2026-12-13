Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify b850e5a73a880d654af3fe2444a069bc0fe8525f` and `git rev-parse --verify b5480c6ba2c9722be8886fae2f86ae3c710c3d74` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames b850e5a73a880d654af3fe2444a069bc0fe8525f b5480c6ba2c9722be8886fae2f86ae3c710c3d74 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  b850e5a73a880d654af3fe2444a069bc0fe8525f

head               b5480c6ba2c9722be8886fae2f86ae3c710c3d74

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames b850e5a73a880d654af3fe2444a069bc0fe8525f b5480c6ba2c9722be8886fae2f86ae3c710c3d74

Review concern 01 of 01: Comments-only prompt mode and UI toggle (`comments-only-prompt`)

The what:

The comments sheet adds a persisted Full / Comments only segmented control beside the prompt preview, backed by a mode branch in `commentsPrompt`.

Hunk refs for this concern:
- src/ui/lib/review-comments.ts
- src/ui/lib/review-comments.test.ts
- src/ui/components/Kicker.tsx
- src/ui/components/CommentsSheet.tsx
- e2e/ui.spec.ts