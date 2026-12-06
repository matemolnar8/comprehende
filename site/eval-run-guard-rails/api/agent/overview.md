Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 818e31a91156cc43fc01b73dd487a58c2ef4c2eb` and `git rev-parse --verify 48bcaba2743acaf109596e4b3cbffdc5108cc2a4` in this repository.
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

base (merge-base)  818e31a91156cc43fc01b73dd487a58c2ef4c2eb

head               48bcaba2743acaf109596e4b3cbffdc5108cc2a4

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 818e31a91156cc43fc01b73dd487a58c2ef4c2eb 48bcaba2743acaf109596e4b3cbffdc5108cc2a4

Commits:
- 48bcaba2 Docs: AGENTS.md names eval exit 2 for lost trials
- 6ce3e268 Docs: eval exit codes, quota stop, CLI snapshot, and eval:compare
- 03d6136c Eval: add eval:compare to pool and compare two runs
- c1d7b4f5 Eval: stop on quota or login failure, count lost trials, snapshot dist

Sources:
- commit Eval: stop on quota or login failure, count lost trials, snapshot dist

The title:

Eval runs stop on dead quota, keep their CLI, and compare

The why:

Quota and login failures cut past eval runs while the runner marked trials failed and kept spending.

The what (large):

Four eval-runner guard rails: a quota stop with lost-trial counts, a per-run CLI snapshot, child cleanup on stop signals, and `pnpm eval:compare`.

## Review concerns

### 01 Lost trials exit 2 (`lost-trials`)

`trialLost` in `result.ts` marks a trial with a producer error or an unfinished grader, and `runExitCode` exits 2 for any such trial. The run prints `trials N  ok A  failed B  lost C` after the totals.

Attention (contract):
A run with one lost trial and one failed expect now exits 2, not 1, so exit 1 alone no longer means a skill regression. The CI eval step fails on any nonzero code, so CI still goes red. A local script that tests for exactly 1 misses the new code.

[groups/lost-trials.md](groups/lost-trials.md)

### 02 Stop on quota or login (`infra-stop`)

`classifyInfraError` in `infra.ts` reads a failed producer or grader error, and `run.ts` starts no new trial after the first quota or login failure, then prints a `STOPPED:` line with the next step. Before a run that spends the Muse subscription, `checkMuseAllowance` refuses a spent window.

Attention (risk):
The `QUOTA` pattern also matches `rate limit`, `API error 429`, and `status 429`. A short rate-limit 429 on one trial therefore skips the producer retry and stops every trial not yet started, which then count as lost. The run accepts losing trials to a transient limit to avoid spending on a dead quota.

Depends on:
- 01 Lost trials exit 2 (`lost-trials`)

[groups/infra-stop.md](groups/infra-stop.md)

### 03 Per-run CLI snapshot (`cli-snapshot`)

`snapshotCli` in `skill.ts` copies `dist/` and `package.json` to `eval/runs/<stamp>/cli/`, and every case runs that copy and exports its site from its `dist/ui`. The run deletes `cli/` at the end unless `--keep`, and `summary.json` records `cliVersion`.

Attention (tradeoff):
Each run copies all of `dist/`, about 20 MB with the UI assets, before the first case. That costs disk and a second of start time per run, and in return a `pnpm build` during a run no longer changes cases in flight.

[groups/cli-snapshot.md](groups/cli-snapshot.md)

### 04 End agents on stop signals (`stop-signals`)

`spawnChild` in `children.ts` tracks every agent process, and `exitOnStopSignals` sends them SIGTERM, then SIGKILL after 5 seconds, before `run.ts` exits with 130 or 143. Muse, Claude Code, and Cursor runs all spawn through it.

[groups/stop-signals.md](groups/stop-signals.md)

### 05 pnpm eval:compare (`compare`)

`compare.ts` parses two `summary.json` files with zod and prints min, median, and max per case and for the run total, with lost trials counted apart. It refuses runs with a different case set, producer, effort, or grader unless `--force`.

[groups/compare.md](groups/compare.md)