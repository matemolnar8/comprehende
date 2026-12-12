Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c3ec8612d0896862f04f0543ec82a3217a70d58b` and `git rev-parse --verify b49319ccb8107383c3d6f573110648d46cf42171` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames c3ec8612d0896862f04f0543ec82a3217a70d58b b49319ccb8107383c3d6f573110648d46cf42171 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  c3ec8612d0896862f04f0543ec82a3217a70d58b

head               b49319ccb8107383c3d6f573110648d46cf42171

Named refs at pin: c3ec8612 ... HEAD

Read the diff:

git diff --find-renames c3ec8612d0896862f04f0543ec82a3217a70d58b b49319ccb8107383c3d6f573110648d46cf42171

Review concern 01 of 01: Use groupSourceIds in pin routing, live payload, and UI source open (`group-source-derivation`)

The why:

Three readers still read raw `group.sources` while `GroupBrief` already used `groupSourceIds`, causing inconsistent source resolution when a group cites a source inline without repeating it in `group.sources`.

The what:

Replaces raw `group.sources` lookups with `groupSourceIds(group)` in `src/schema/source.ts`, `src/api/live.ts`, and `src/ui/lib/claims.ts`, simplifies `GroupBrief.tsx` to read the derived payload directly, and adds unit tests across all group prose fields and explicit ids.

Hunk refs for this concern:
- src/schema/source.ts
- src/schema/source.test.ts
- src/api/live.ts
- src/api/live.test.ts
- src/ui/lib/claims.ts
- src/ui/lib/claims.test.ts
- src/ui/components/GroupBrief.tsx