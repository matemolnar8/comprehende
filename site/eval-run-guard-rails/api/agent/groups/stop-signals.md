Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 818e31a91156cc43fc01b73dd487a58c2ef4c2eb` and `git rev-parse --verify 80124a183b7cf6cb96a99a44cc848820a06fb822` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb 80124a183b7cf6cb96a99a44cc848820a06fb822 -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  818e31a91156cc43fc01b73dd487a58c2ef4c2eb

head               80124a183b7cf6cb96a99a44cc848820a06fb822

Named refs at pin: origin/main ... origin/t3/eval-run-guard-rails

Read the diff:

git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb 80124a183b7cf6cb96a99a44cc848820a06fb822

Review concern 04 of 05: End agents on stop signals (`stop-signals`)

Part: Stop signals

The what:

`spawnChild` in `children.ts` tracks every agent process, and `exitOnStopSignals` sends them SIGTERM, then SIGKILL after 5 seconds, before `run.ts` exits with 130 or 143. Muse, Claude Code, and Cursor runs all spawn through it.

Hunk refs for this concern:
- scripts/eval/children.ts
- scripts/eval/children.test.ts
- scripts/eval/headless.ts@1+1
- scripts/eval/headless.ts@9+9
- scripts/eval/musecode.ts@1+1
- scripts/eval/musecode.ts@220+221
- scripts/eval/musecode.ts@245+246
- scripts/eval/musecode.ts@389+462
- scripts/eval/run.ts@23+23
- scripts/eval/run.ts@378+466
- docs/eval.md@32+32
- scripts/eval/musecode.ts@417+490