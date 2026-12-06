Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 818e31a91156cc43fc01b73dd487a58c2ef4c2eb` and `git rev-parse --verify e744cd7684f703be451ec0da7352cf792fdbb94b` in this repository.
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

head               e744cd7684f703be451ec0da7352cf792fdbb94b

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb e744cd7684f703be451ec0da7352cf792fdbb94b

Commits:
- e744cd76 Export: keep a group id with / in one file name
- 5f0ad613 Export: write group files under their decoded ids

Sources:
- commit Export: write group files under their decoded ids
- commit Export: keep a group id with / in one file name

The title:

Export: write group files under their decoded ids

The what (small):

A static export writes group files under decoded names, so hosts find them.

## Review concerns

### 01 Decoded group file names (`decoded-group-files`)

`apiRel` in `paths.ts` encodes group ids only for URLs; `apiFsRel` writes them decoded, and `paths.test.ts` pins both cases.

Attention (risk):
Group ids come from `review.json`, which an agent writes, and the schema accepts any non-empty id. On disk only `/` and `\` stay encoded, so `../../x` becomes the one file `..%2F..%2Fx.json` inside the export folder; without that, `export` wrote it outside. An id with a slash still gets a 404 on a static host, as before this change.

[groups/decoded-group-files.md](groups/decoded-group-files.md)