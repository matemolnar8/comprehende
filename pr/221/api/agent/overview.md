Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 818e31a91156cc43fc01b73dd487a58c2ef4c2eb` and `git rev-parse --verify 5c5fd4a00f1c85515a8b5568ff0c3535b6a20c20` in this repository.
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

base (merge-base)  818e31a91156cc43fc01b73dd487a58c2ef4c2eb

head               5c5fd4a00f1c85515a8b5568ff0c3535b6a20c20

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb 5c5fd4a00f1c85515a8b5568ff0c3535b6a20c20

Commits:
- 5c5fd4a0 Export: escape * in group file names too
- e091681c Export: keep every group file name valid and distinct
- e744cd76 Export: keep a group id with / in one file name
- 5f0ad613 Export: write group files under their decoded ids

Sources:
- commit Export: write group files under their decoded ids
- commit Export: keep a group id with / in one file name
- commit Export: keep every group file name valid and distinct
- commit Export: escape * in group file names too

The title:

Export: write group files under their decoded ids

The what (small):

A static export writes group files under decoded names, so hosts find them.

## Review concerns

### 01 Decoded group file names (`decoded-group-files`)

`apiRel` in `paths.ts` encodes group ids only for URLs; `apiFsRel` writes them decoded through `groupFileName`, and both tests pin the result. The export parity test now serves a group whose id has a space and an accent from a static copy.

Attention (risk):
Group ids come from `review.json`, which an agent writes, and the schema accepts any non-empty id. On disk `groupFileName` still escapes `/`, `\`, control characters, `: * ? " < > |`, and a `%` before two hex digits, so no id leaves the export folder, crashes the write on Windows, or shares a file with another id. A group whose id holds one of those characters gets a 404 on a static host, as every special id did before this change.

[groups/decoded-group-files.md](groups/decoded-group-files.md)