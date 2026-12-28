Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify a2c67cd186d9167e547ba05e8bceb7ead092e9af` and `git rev-parse --verify 1810d06c84cdc78ba0864ba25455d7c3738ff871` in this repository.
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

head               1810d06c84cdc78ba0864ba25455d7c3738ff871

Named refs at pin: a2c67cd1 ... perf/bundle-cli-deps

Read the diff:

git diff --find-renames a2c67cd186d9167e547ba05e8bceb7ead092e9af 1810d06c84cdc78ba0864ba25455d7c3738ff871

Commits:
- 1810d06c perf(cli): start about 120 ms faster by bundling zod and culori

The title:

Start the CLI faster by bundling zod and culori

The why:

Every CLI command loaded 246 separate `zod` and `culori` module files at startup.

The what (small):

The build compiles `zod` and `culori` into `dist/cli/main.js`, so the npm package has no dependencies.

## Review concerns

### 01 Bundle the two runtime packages (`bundle-cli-deps`)

`culori` and `zod` move to `devDependencies`, which makes `vp pack` compile them into the CLI file. The build also copies their license notices to `dist/licenses`, and `pack:smoke` checks both results.

Attention (tradeoff):
An installed `comprehende` no longer lists `zod` or `culori`, so `npm audit` on a user's machine does not report a security problem in them. A user also cannot get a patched version through the old `^` ranges. Each fix needs a new `comprehende` release. Decide if the faster start is worth that duty.

[groups/bundle-cli-deps.md](groups/bundle-cli-deps.md)