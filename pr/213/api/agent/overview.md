Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 0aa040e088a1cb7acd617af8c1c3a9f3784d196a` and `git rev-parse --verify dc07a887509c201fee7f08cc665e13f2efaa2999` in this repository.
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

head               dc07a887509c201fee7f08cc665e13f2efaa2999

Named refs at pin: 0aa040e088a1cb7acd617af8c1c3a9f3784d196a ... dc07a887509c201fee7f08cc665e13f2efaa2999

Read the diff:

git diff --find-renames 0aa040e088a1cb7acd617af8c1c3a9f3784d196a dc07a887509c201fee7f08cc665e13f2efaa2999

Commits:
- dc07a887 Scripts: use import.meta.dirname for the package root
- 2fa575fb Scripts: detect the entry module with import.meta.main
- 2ec5582f Run TypeScript scripts with vpx instead of tsx

Sources:
- pr PR #213 vite-plus 1.8.0 ships `vpx`; tsx goes.
  https://github.com/matemolnar8/comprehende/pull/213

The title:

Scripts run with Vite+'s vpx instead of tsx, and use Node's import.meta builtins

The why:

[PR #213](source:s1) says every TypeScript script still ran through `tsx`, although the repo runs Vite+.

The what (small):

Scripts move from `tsx` to `vpx`, and six scripts adopt `import.meta.main` and `import.meta.dirname`.

## Review concerns

### 01 Run scripts with vpx (`vpx`)

The vite-plus catalog moves from 1.1.0 to 1.8.0, and every caller of `tsx` now calls `vpx`.

Attention (risk):
The lockfile resolves vite-plus 1.8.0 with `@tsrs/*@7.1.0-beta.tsrs4`, so `vp check` type-checks with a TypeScript 7.1 beta, not `typescript@7.0.2`. Releases from 1.7.0 on do this; 1.6.0 is the last that does not. Decide whether a beta type checker in CI is acceptable for the newest stable `vpx`.

[groups/vpx.md](groups/vpx.md)

### 02 Scripts use import.meta builtins (`builtins`)

Six scripts gate their run on `import.meta.main`, and four build the package root from `import.meta.dirname`.

[groups/builtins.md](groups/builtins.md)