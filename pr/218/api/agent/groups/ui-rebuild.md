Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 818e31a91156cc43fc01b73dd487a58c2ef4c2eb` and `git rev-parse --verify 8e3865c030bed9d378b66c0892313a33d996c302` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb 8e3865c030bed9d378b66c0892313a33d996c302 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  818e31a91156cc43fc01b73dd487a58c2ef4c2eb

head               8e3865c030bed9d378b66c0892313a33d996c302

Named refs at pin: origin/main ... origin/t3/serve-survive-restarts

Read the diff:

git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb 8e3865c030bed9d378b66c0892313a33d996c302

Review concern 01 of 03: UI from disk with fallback (`ui-rebuild`)

Part: Rebuild-safe UI

The why:

Before the [later commit](source:s3), a rebuilt UI needed a restart, so an agent checking a UI change saw the old UI.

The what:

`startServer` reads `dist/ui` into a map at start. `serveUi` serves an `/assets/` name from that map first, and every other file from disk first, with the map as fallback.

Attention (tradeoff):
`readUi` reads every file under `dist/ui` (about 20 MB here) into memory before the server listens, and keeps it for the life of the process. In exchange, a request during `pnpm build`, a chunk the build is still writing, and an old page asking for a removed chunk all get the start-up bytes. `readWhole` treats an empty file, or one that grew during the read, as not there; a write that pauses after that check can still slip through. A page opened on a later build can still miss a lazy chunk after the next build, until a reload.

Hunk refs for this concern:
- src/server/http.ts@1+1
- src/server/http.ts@49+53
- src/server/http.ts@93+168
- src/server/http.ts@126+201
- src/server/http.test.ts@1+1
- src/server/http.test.ts@242+242
- CONTRIBUTING.md