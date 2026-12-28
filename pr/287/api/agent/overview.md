Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify a2c67cd186d9167e547ba05e8bceb7ead092e9af` and `git rev-parse --verify d6374b2f558c5cd7f6074c2dab619f5ffc4f41d9` in this repository.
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

base (merge-base)  a2c67cd186d9167e547ba05e8bceb7ead092e9af

head               d6374b2f558c5cd7f6074c2dab619f5ffc4f41d9

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames a2c67cd186d9167e547ba05e8bceb7ead092e9af d6374b2f558c5cd7f6074c2dab619f5ffc4f41d9

Commits:
- d6374b2f perf(ui): stop shipping a 622 KB highlighter engine that never loads

Sources:
- commit d6374b2f

The title:

Stop shipping a 622 KB highlighter engine that never loads

The why:

Every export and npm tarball [carried an engine that the UI never loads](source:c1).

The what (small):

The UI build leaves out Shiki's Oniguruma engine and always uses the JavaScript regex engine.

## Review concerns

### 01 Leave out the Oniguruma engine (`drop-oniguruma`)

An alias in `vite.config.ts` replaces `shiki/wasm` with a module that throws, for the page and the worker builds. With no `wasm-*.js` chunk left, the `dedupeOnigurumaWasm` plugin goes away.

Attention (tradeoff):
The build no longer has a second engine to fall back on. If code selects `shiki-wasm`, `noOniguruma` throws and every diff stays blank. `PierreDiffPool` names `shiki-js` so that a new `@pierre/diffs` default cannot cause this. Decide if that one line is enough protection.

[groups/drop-oniguruma.md](groups/drop-oniguruma.md)