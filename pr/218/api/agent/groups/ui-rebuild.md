Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 818e31a91156cc43fc01b73dd487a58c2ef4c2eb` and `git rev-parse --verify 05249f71cf8a0c18686218b05a7061dc1f2e10f5` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb 05249f71cf8a0c18686218b05a7061dc1f2e10f5 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  818e31a91156cc43fc01b73dd487a58c2ef4c2eb

head               05249f71cf8a0c18686218b05a7061dc1f2e10f5

Named refs at pin: origin/main ... t3/serve-survive-restarts

Read the diff:

git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb 05249f71cf8a0c18686218b05a7061dc1f2e10f5

Review concern 01 of 03: UI from disk with fallback (`ui-rebuild`)

Part: Rebuild-safe UI

The why:

Before the [later commit](source:s3), a rebuilt UI needed a restart, so an agent checking a UI change saw the old UI.

The what:

`startServer` reads `dist/ui` into a map at start, and `serveUi` serves each file from disk first, then from that map.

Attention (tradeoff):
`readUi` reads every file under `dist/ui` with `readFileSync` before the server listens, and keeps all bytes in memory for the life of the process. In exchange, a request during `pnpm build` and an old page asking for a removed hashed chunk both get a 200. The 503 "UI is missing" error now fires only when no start-up copy exists and the root is gone.

Hunk refs for this concern:
- src/server/http.ts@1+1
- src/server/http.ts@49+53
- src/server/http.ts@93+138
- src/server/http.ts@126+171
- src/server/http.test.ts@1+1
- src/server/http.test.ts@242+242
- CONTRIBUTING.md