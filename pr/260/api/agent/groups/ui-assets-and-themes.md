Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 561e9174d277620878f834746e544acd575a0db5` and `git rev-parse --verify 344123f1a905ae52b6528ae492ec7fdbc4a67bb0` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 561e9174d277620878f834746e544acd575a0db5 344123f1a905ae52b6528ae492ec7fdbc4a67bb0 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  561e9174d277620878f834746e544acd575a0db5

head               344123f1a905ae52b6528ae492ec7fdbc4a67bb0

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 561e9174d277620878f834746e544acd575a0db5 344123f1a905ae52b6528ae492ec7fdbc4a67bb0

Review concern 01 of 03: UI build diet and theme pruning (`ui-assets-and-themes`)

Part: export-diet

The what:

Drops legacy .woff fonts and the duplicate worker Oniguruma WASM chunk during the Vite build, emits a shiki-themes.json manifest, and prunes unused syntax theme chunks during exportStaticSite.

Attention (tradeoff):
dedupeOnigurumaWasm rewrites worker references to the main wasm-*.js chunk after hashing without re-hashing worker-*.js; it checks exact body equality past the leading var/let/const keyword and leaves both files untouched if upstream output diverges.

Hunk refs for this concern:
- src/schema/types.ts
- src/ui/lib/theme.ts
- src/api/shiki-themes.ts
- src/api/shiki-themes.test.ts
- src/api/snapshot.ts
- vite-shiki-langs.ts
- vite-ui-assets.ts
- vite.config.ts
- src/api/export.test.ts@181+197
- scripts/pack-smoke.ts