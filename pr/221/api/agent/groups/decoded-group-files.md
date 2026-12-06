Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 818e31a91156cc43fc01b73dd487a58c2ef4c2eb` and `git rev-parse --verify e744cd7684f703be451ec0da7352cf792fdbb94b` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb e744cd7684f703be451ec0da7352cf792fdbb94b -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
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

Review concern 01 of 01: Decoded group file names (`decoded-group-files`)

The what:

`apiRel` in `paths.ts` encodes group ids only for URLs; `apiFsRel` writes them decoded, and `paths.test.ts` pins both cases.

Attention (risk):
Group ids come from `review.json`, which an agent writes, and the schema accepts any non-empty id. On disk only `/` and `\` stay encoded, so `../../x` becomes the one file `..%2F..%2Fx.json` inside the export folder; without that, `export` wrote it outside. An id with a slash still gets a 404 on a static host, as before this change.

Hunk refs for this concern:
- src/api/paths.ts
- src/api/paths.test.ts