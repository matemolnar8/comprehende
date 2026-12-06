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

Review concern 02 of 05: Stop on quota or login (`infra-stop`)

Part: Quota stop

The what:

`classifyInfraError` in `infra.ts` reads a failed producer or grader error, and `run.ts` starts no new trial after the first quota or login failure, then prints a `STOPPED:` line with the next step. Before a run that spends the Muse subscription, `checkMuseAllowance` refuses a spent window and the run exits 2.

Attention (risk):
Only spent-window wording stops the run: `quota exhausted`, `usage limit`, `5-hour limit`, `hit your limit`. A bare 429 or rate limit gets the producer's one retry instead. A provider that words a spent quota another way keeps the run going, and each later trial fails on its own.

Depends on:
- 01 Lost trials exit 2 (`lost-trials`)

Hunk refs for this concern:
- scripts/eval/infra.ts
- scripts/eval/infra.test.ts
- scripts/eval/claudecode.ts
- scripts/eval/cursor.ts
- scripts/eval/headless.ts@53+49
- scripts/eval/musecode.ts@1+1
- scripts/eval/musecode.ts@274+274
- scripts/eval/musecode.ts@318+391
- scripts/eval/musecode.ts@329+402
- scripts/eval/musecode.ts@340+413
- scripts/eval/musecode.ts@427+502
- scripts/eval/musecode.test.ts
- scripts/eval/run.ts@23+23
- scripts/eval/run.ts@82+86
- scripts/eval/run.ts@119+135
- scripts/eval/run.ts@163+214
- scripts/eval/run.ts@269+330
- scripts/eval/run.ts@335+415
- scripts/eval/run.test.ts
- scripts/eval/args.ts
- docs/eval.md@32+32
- docs/eval.md@61+61