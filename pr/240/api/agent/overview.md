Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify c3ec8612d0896862f04f0543ec82a3217a70d58b` and `git rev-parse --verify 8778df78988799b58763fc977ef09b652e71e4c2` in this repository.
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

head               8778df78988799b58763fc977ef09b652e71e4c2

Named refs at pin: c3ec8612 ... HEAD

Read the diff:

git diff --find-renames c3ec8612d0896862f04f0543ec82a3217a70d58b 8778df78988799b58763fc977ef09b652e71e4c2

Commits:
- 8778df78 Address PR-3 review nits: narrow --source check, drop dead count guards, mark PATH test serial
- 8a46e340 Fix mechanical rename/copy classification and detect linguist-generated

The title:

Fix mechanical rename/copy classification and detect linguist-generated files

The what (medium):

Prevents edited renames from hiding inside the mechanical group, fixes unreachable pure-copy classification, and reads `.gitattributes` `linguist-generated` entries in one batched git call.

## Review concerns

### 01 Route edited renames to review and keep pure copies mechanical (`pure-relocation-classification`)

Requires zero added and removed lines (plus 100% similarity for hunkless binaries) before classifying a file as `copy` or `rename`, letting edited relocations fall through to `logic`, `test`, or `docs`. Removes the now-redundant zero-count checks in `isPureRename` and `batch.ts`.

[groups/pure-relocation-classification.md](groups/pure-relocation-classification.md)

### 02 Detect linguist-generated files from .gitattributes (`linguist-generated-attrs`)

Runs one batched `git check-attr --source=<ref> --stdin -z linguist-generated` call in parallel with header grep, merges `set`/`true` matches, and removes explicit `unset`/`false` opt-outs. Falls back to header-only detection on git <2.40 when `--source` is unsupported.

[groups/linguist-generated-attrs.md](groups/linguist-generated-attrs.md)