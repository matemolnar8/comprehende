Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c3ec8612d0896862f04f0543ec82a3217a70d58b` and `git rev-parse --verify 9dcd1304790d7ff776615d93544ba25ab12cce6b` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames c3ec8612d0896862f04f0543ec82a3217a70d58b 9dcd1304790d7ff776615d93544ba25ab12cce6b -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  c3ec8612d0896862f04f0543ec82a3217a70d58b

head               9dcd1304790d7ff776615d93544ba25ab12cce6b

Named refs at pin: c3ec8612 ... HEAD

Read the diff:

git diff --find-renames c3ec8612d0896862f04f0543ec82a3217a70d58b 9dcd1304790d7ff776615d93544ba25ab12cce6b

Review concern 01 of 01: Aggregate and format cross-file moved-block provenance (`digest-moved-provenance`)

The why:

Moved lines were already computed by `readDiff`, but `digest` showed only the `move` kind without naming which files lines came from or went to.

The what:

Adds `collectMovedPeers` and `formatMovedSide` in `src/review/digest.ts` to record cross-file peers (skipping self-moves, mapping renamed peers from `oldPath` to `path`, and suppressing `replaces` peers) and format pure moves and >=10-line partial extractions with unit tests.

Hunk refs for this concern:
- src/review/digest.ts
- src/review/digest.test.ts