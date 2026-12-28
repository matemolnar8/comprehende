Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify a2c67cd186d9167e547ba05e8bceb7ead092e9af` and `git rev-parse --verify 1810d06c84cdc78ba0864ba25455d7c3738ff871` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames a2c67cd186d9167e547ba05e8bceb7ead092e9af 1810d06c84cdc78ba0864ba25455d7c3738ff871 -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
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

Review concern 01 of 01: Bundle the two runtime packages (`bundle-cli-deps`)

The what:

`culori` and `zod` move to `devDependencies`, which makes `vp pack` compile them into the CLI file. The build also copies their license notices to `dist/licenses`, and `pack:smoke` checks both results.

Attention (tradeoff):
An installed `comprehende` no longer lists `zod` or `culori`, so `npm audit` on a user's machine does not report a security problem in them. A user also cannot get a patched version through the old `^` ranges. Each fix needs a new `comprehende` release. Decide if the faster start is worth that duty.

Hunk refs for this concern:
- package.json
- scripts/pack-smoke.ts
- vite.config.ts