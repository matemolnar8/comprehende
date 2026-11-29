Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 0aa040e088a1cb7acd617af8c1c3a9f3784d196a` and `git rev-parse --verify f5ca2fc62c2f1b79bf815e6a4afcc5bd656dbf4f` in this repository.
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

base (merge-base)  0aa040e088a1cb7acd617af8c1c3a9f3784d196a

head               f5ca2fc62c2f1b79bf815e6a4afcc5bd656dbf4f

Named refs at pin: 0aa040e088a1cb7acd617af8c1c3a9f3784d196a ... origin/t3/use-vpx-and-builtins

Read the diff:

git diff --find-renames 0aa040e088a1cb7acd617af8c1c3a9f3784d196a f5ca2fc62c2f1b79bf815e6a4afcc5bd656dbf4f

Commits:
- f5ca2fc6 CLI: fail loudly on Node before 24.2; tsconfig stops describing emit
- 9e1da718 Build the CLI with vp pack instead of tsc
- 68a77974 CLI: detect the entry module with import.meta.main; require Node 24.2
- dc07a887 Scripts: use import.meta.dirname for the package root
- 2fa575fb Scripts: detect the entry module with import.meta.main
- 2ec5582f Run TypeScript scripts with vpx instead of tsx

Sources:
- pr PR #213 Move to Vite+ and Node builtins; users see no change.
  https://github.com/matemolnar8/comprehende/pull/213

The title:

Scripts and CLI build move to Vite+ builtins (vpx, vp pack) and Node's import.meta

The why:

[PR #213](source:s1) says every TypeScript script still ran through `tsx` and the CLI built with a bare `tsc`, although the repo runs Vite+.

The what (medium):

Scripts move from `tsx` to `vpx`, scripts and the CLI adopt `import.meta.main`, and `vp pack` builds the CLI.

## Review concerns

### 01 Run scripts with vpx (`vpx`)

The vite-plus catalog moves from 1.1.0 to 1.8.0, and every caller of `tsx` now calls `vpx`.

Attention (risk):
The lockfile resolves vite-plus 1.8.0 with `@tsrs/*@7.1.0-beta.tsrs4`, so `vp check` type-checks with a TypeScript 7.1 beta, not `typescript@7.0.2`. Releases from 1.7.0 on do this; 1.6.0 is the last that does not. Decide whether a beta type checker in CI is acceptable for the newest stable `vpx`.

[groups/vpx.md](groups/vpx.md)

### 02 Scripts use import.meta builtins (`builtins`)

Six scripts gate their run on `import.meta.main`, and four build the package root from `import.meta.dirname`.

[groups/builtins.md](groups/builtins.md)

### 03 CLI requires Node 24.2 (`cli-main`)

The published CLI runs `run()` only when `import.meta.main` is true, so the engines floor moves to Node 24.2.

Attention (contract):
On Node 24.0 and 24.1 `import.meta.main` is `undefined`. Before, `comprehende --version` printed `0.14.0` there; now it prints `comprehende requires Node.js 24.2 or later (this is v24.1.0)` and exits 1. Decide whether dropping those two Node releases is acceptable for the published CLI.

Depends on:
- 02 Scripts use import.meta builtins (`builtins`)

[groups/cli-main.md](groups/cli-main.md)

### 04 Build the CLI with vp pack (`pack`)

The new `pack` block in `vite.config.ts` bundles `src/cli/main.ts` into `dist/cli/main.js`, and `pnpm build` runs it before `vp build`.

Attention (tradeoff):
`vp pack` only transpiles, so `pnpm build` no longer fails on a type error the way `tsc -p tsconfig.build.json` did. CI still gates `publish` on the `check` job, which runs `vp check`. Decide whether a local build that skips type checks is acceptable.

[groups/pack.md](groups/pack.md)