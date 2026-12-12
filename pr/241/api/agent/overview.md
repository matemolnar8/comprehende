Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c3ec8612d0896862f04f0543ec82a3217a70d58b` and `git rev-parse --verify 9dcd1304790d7ff776615d93544ba25ab12cce6b` in this repository.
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

base (merge-base)  c3ec8612d0896862f04f0543ec82a3217a70d58b

head               9dcd1304790d7ff776615d93544ba25ab12cce6b

Named refs at pin: c3ec8612 ... HEAD

Read the diff:

git diff --find-renames c3ec8612d0896862f04f0543ec82a3217a70d58b 9dcd1304790d7ff776615d93544ba25ab12cce6b

Commits:
- 9dcd1304 Address PR-6 review findings: hunk-based pureMove, suppress replaces peers, drop 10% filter, map renamed peers
- 5772489f feat(digest): surface moved-block provenance per file

The title:

Surface moved-block provenance in digest

The what (medium):

Aggregates existing `line.moved` metadata per file in `buildDigest` and prints `moved from` / `moved to` hints in `formatDigest` for pure moves and substantial cross-file extractions.

## Review concerns

### 01 Aggregate and format cross-file moved-block provenance (`digest-moved-provenance`)

Adds `collectMovedPeers` and `formatMovedSide` in `src/review/digest.ts` to record cross-file peers (skipping self-moves, mapping renamed peers from `oldPath` to `path`, and suppressing `replaces` peers) and format pure moves and >=10-line partial extractions with unit tests.

[groups/digest-moved-provenance.md](groups/digest-moved-provenance.md)