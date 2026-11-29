Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 0aa040e088a1cb7acd617af8c1c3a9f3784d196a` and `git rev-parse --verify f5ca2fc62c2f1b79bf815e6a4afcc5bd656dbf4f` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 0aa040e088a1cb7acd617af8c1c3a9f3784d196a f5ca2fc62c2f1b79bf815e6a4afcc5bd656dbf4f -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  0aa040e088a1cb7acd617af8c1c3a9f3784d196a

head               f5ca2fc62c2f1b79bf815e6a4afcc5bd656dbf4f

Named refs at pin: 0aa040e088a1cb7acd617af8c1c3a9f3784d196a ... origin/t3/use-vpx-and-builtins

Read the diff:

git diff --find-renames 0aa040e088a1cb7acd617af8c1c3a9f3784d196a f5ca2fc62c2f1b79bf815e6a4afcc5bd656dbf4f

Review concern 04 of 04: Build the CLI with vp pack (`pack`)

Part: vp pack

The what:

The new `pack` block in `vite.config.ts` bundles `src/cli/main.ts` into `dist/cli/main.js`, and `pnpm build` runs it before `vp build`.

Attention (tradeoff):
`vp pack` only transpiles, so `pnpm build` no longer fails on a type error the way `tsc -p tsconfig.build.json` did. CI still gates `publish` on the `check` job, which runs `vp check`. Decide whether a local build that skips type checks is acceptable.

Hunk refs for this concern:
- vite.config.ts
- package.json@32+32
- tsconfig.build.json
- tsconfig.json
- scripts/tsconfig.json