Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c3ec8612d0896862f04f0543ec82a3217a70d58b` and `git rev-parse --verify 8778df78988799b58763fc977ef09b652e71e4c2` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames c3ec8612d0896862f04f0543ec82a3217a70d58b 8778df78988799b58763fc977ef09b652e71e4c2 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  c3ec8612d0896862f04f0543ec82a3217a70d58b

head               8778df78988799b58763fc977ef09b652e71e4c2

Named refs at pin: c3ec8612 ... HEAD

Read the diff:

git diff --find-renames c3ec8612d0896862f04f0543ec82a3217a70d58b 8778df78988799b58763fc977ef09b652e71e4c2

Review concern 01 of 02: Route edited renames to review and keep pure copies mechanical (`pure-relocation-classification`)

The why:

Previously, `classifyKind` checked `status === "renamed"` before `relocation.kind === "copy"` and treated every renamed file as mechanical even when its lines changed.

The what:

Requires zero added and removed lines (plus 100% similarity for hunkless binaries) before classifying a file as `copy` or `rename`, letting edited relocations fall through to `logic`, `test`, or `docs`. Removes the now-redundant zero-count checks in `isPureRename` and `batch.ts`.

Hunk refs for this concern:
- src/review/digest.ts
- src/review/batch.ts
- src/review/digest.test.ts
- src/review/batch.test.ts
- src/cli/commands.test.ts