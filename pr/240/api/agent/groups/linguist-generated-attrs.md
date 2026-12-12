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

Review concern 02 of 02: Detect linguist-generated files from .gitattributes (`linguist-generated-attrs`)

The why:

Generated files marked only in `.gitattributes` lacked header markers, so `pregroup` and `batch` treated them as hand-written code.

The what:

Runs one batched `git check-attr --source=<ref> --stdin -z linguist-generated` call in parallel with header grep, merges `set`/`true` matches, and removes explicit `unset`/`false` opt-outs. Falls back to header-only detection on git <2.40 when `--source` is unsupported.

Hunk refs for this concern:
- src/git/generated.ts
- src/git/generated.test.ts
- src/schema/types.ts