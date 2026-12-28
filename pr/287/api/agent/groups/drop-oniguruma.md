Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify a2c67cd186d9167e547ba05e8bceb7ead092e9af` and `git rev-parse --verify d6374b2f558c5cd7f6074c2dab619f5ffc4f41d9` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames a2c67cd186d9167e547ba05e8bceb7ead092e9af d6374b2f558c5cd7f6074c2dab619f5ffc4f41d9 -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  a2c67cd186d9167e547ba05e8bceb7ead092e9af

head               d6374b2f558c5cd7f6074c2dab619f5ffc4f41d9

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames a2c67cd186d9167e547ba05e8bceb7ead092e9af d6374b2f558c5cd7f6074c2dab619f5ffc4f41d9

Review concern 01 of 01: Leave out the Oniguruma engine (`drop-oniguruma`)

The why:

The plugin [edited worker files after their names were hashed](source:c1), so two builds could hold different content under one `worker-*.js` name.

The what:

An alias in `vite.config.ts` replaces `shiki/wasm` with a module that throws, for the page and the worker builds. With no `wasm-*.js` chunk left, the `dedupeOnigurumaWasm` plugin goes away.

Attention (tradeoff):
The build no longer has a second engine to fall back on. If code selects `shiki-wasm`, `noOniguruma` throws and every diff stays blank. `PierreDiffPool` names `shiki-js` so that a new `@pierre/diffs` default cannot cause this. Decide if that one line is enough protection.

Hunk refs for this concern:
- vite.config.ts
- src/ui/lib/no-oniguruma.ts
- src/ui/PierreDiff.tsx
- vite-ui-assets.ts
- scripts/pack-smoke.ts