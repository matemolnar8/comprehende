Answer questions about this review concern.

## Steps

When no question follows this paste, explain this review concern.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 818e31a91156cc43fc01b73dd487a58c2ef4c2eb` and `git rev-parse --verify bf9518c41cb648c96e455c594b1dfdfee6c2674f` in this repository.
   Done when both objects exist.

2. Load the hunks.
   A hunk ref is a pointer into the live git diff at the pinned SHAs.
   For each hunk ref, run `git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb bf9518c41cb648c96e455c594b1dfdfee6c2674f -- <path>` and keep the hunk whose header matches the @@ range.
   Done when every hunk ref has a matching live hunk.

3. Answer from live git.
   Read those hunks. Use the why and the what as interpretation. Live git wins when they disagree.
   When you show code, quote the live git lines.
   Done when the answer quotes the live code.

## Pin

Repository: comprehende
Origin: git@github.com:matemolnar8/comprehende.git

base (merge-base)  818e31a91156cc43fc01b73dd487a58c2ef4c2eb

head               bf9518c41cb648c96e455c594b1dfdfee6c2674f

Named refs at pin: origin/main ... origin/t3/eval-run-guard-rails

Read the diff:

git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb bf9518c41cb648c96e455c594b1dfdfee6c2674f

Review concern 03 of 05: Per-run CLI snapshot (`cli-snapshot`)

Part: CLI snapshot

The what:

`snapshotCli` in `skill.ts` copies `dist/` and `package.json` to `eval/runs/<stamp>/cli/`, and every case runs that copy and exports its site from its `dist/ui`. The run deletes `cli/` at the end, also when it throws, unless `--keep`, and `summary.json` records `cliVersion`.

Attention (tradeoff):
Each run copies all of `dist/`, about 20 MB with the UI assets, before the first case. That costs disk and a second of start time per run, and in return a `pnpm build` during a run no longer changes cases in flight.

Hunk refs for this concern:
- scripts/eval/skill.ts
- scripts/eval/skill.test.ts
- scripts/eval/run.ts@34+36
- scripts/eval/run.ts@82+86
- scripts/eval/run.ts@107+123
- scripts/eval/run.ts@119+135
- scripts/eval/run.ts@197+256
- scripts/eval/run.ts@335+415
- docs/eval.md@32+32