Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 2d90517e0ff1c7c71c08c610c6c61d997102027b` and `git rev-parse --verify 2d54a93ffd732643a954e39fe0a0f04b0745b8c5` in this repository.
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

base (merge-base)  2d90517e0ff1c7c71c08c610c6c61d997102027b

head               2d54a93ffd732643a954e39fe0a0f04b0745b8c5

Named refs at pin: origin/main ... perf/bundle-cli-deps

Read the diff:

git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b 2d54a93ffd732643a954e39fe0a0f04b0745b8c5

Commits:
- 2d54a93f fix(pack): fail the build when a bundled package has no license file
- ef55989a fix(deps): bundle zod 4.6.7, which fixes a known advisory
- 5939f5d5 Merge remote-tracking branch 'origin/main' into perf/bundle-cli-deps
- 1810d06c perf(cli): start about 120 ms faster by bundling zod and culori

Sources:
- pr PR #288
  https://github.com/matemolnar8/comprehende/pull/288

The title:

Start every command about 120 ms faster by bundling zod and culori

The why:

Every CLI command loaded 246 separate `zod` and `culori` module files before it did any work, as [PR #288](source:s1) states.

The what (small):

The build compiles `zod` and `culori` into `dist/cli/main.js`, so the npm package has no dependencies.

## Review concerns

### 01 Bundle the two runtime packages (`bundle-cli-deps`)

`culori` and `zod` move to `devDependencies`, which makes `vp pack` compile them into the CLI file. The build also copies their license notices to `dist/licenses`, and `pack:smoke` checks both results.

Attention (tradeoff):
The bundle holds the `zod` and `culori` versions from `pnpm-lock.yaml`. `npm audit` on a user's machine does not see them, and the old `^` ranges no longer give users a patched version. Each security fix needs a new `comprehende` release. Decide if the faster start is worth that duty.

[groups/bundle-cli-deps.md](groups/bundle-cli-deps.md)