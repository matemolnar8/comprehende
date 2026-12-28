Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 2d90517e0ff1c7c71c08c610c6c61d997102027b` and `git rev-parse --verify 2d54a93ffd732643a954e39fe0a0f04b0745b8c5` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.
   For each hunk ref, run `git diff --find-renames 2d90517e0ff1c7c71c08c610c6c61d997102027b 2d54a93ffd732643a954e39fe0a0f04b0745b8c5 -- <path>`. For a renamed file, pass the old path too.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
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

Review concern 01 of 01: Bundle the two runtime packages (`bundle-cli-deps`)

The what:

`culori` and `zod` move to `devDependencies`, which makes `vp pack` compile them into the CLI file. The build also copies their license notices to `dist/licenses`, and `pack:smoke` checks both results.

Attention (tradeoff):
The bundle holds the `zod` and `culori` versions from `pnpm-lock.yaml`. `npm audit` on a user's machine does not see them, and the old `^` ranges no longer give users a patched version. Each security fix needs a new `comprehende` release. Decide if the faster start is worth that duty.

Hunk refs for this concern:
- package.json
- scripts/pack-smoke.ts
- vite.config.ts