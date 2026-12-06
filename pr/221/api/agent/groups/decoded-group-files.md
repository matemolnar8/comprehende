Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 818e31a91156cc43fc01b73dd487a58c2ef4c2eb` and `git rev-parse --verify 5c5fd4a00f1c85515a8b5568ff0c3535b6a20c20` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb 5c5fd4a00f1c85515a8b5568ff0c3535b6a20c20 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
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

Review concern 01 of 01: Decoded group file names (`decoded-group-files`)

The what:

`apiRel` in `paths.ts` encodes group ids only for URLs; `apiFsRel` writes them decoded through `groupFileName`, and both tests pin the result. The export parity test now serves a group whose id has a space and an accent from a static copy.

Attention (risk):
Group ids come from `review.json`, which an agent writes, and the schema accepts any non-empty id. On disk `groupFileName` still escapes `/`, `\`, control characters, `: * ? " < > |`, and a `%` before two hex digits, so no id leaves the export folder, crashes the write on Windows, or shares a file with another id. A group whose id holds one of those characters gets a 404 on a static host, as every special id did before this change.

Hunk refs for this concern:
- src/api/paths.ts
- src/api/paths.test.ts
- src/api/export.test.ts@8+8
- src/api/export.test.ts@39+43
- src/api/export.test.ts@54+62