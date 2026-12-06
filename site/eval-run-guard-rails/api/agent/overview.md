Answer questions about this git change.

## Steps

When no question follows this paste, explain this change.

1. Resolve the pinned SHAs.
   Run `git rev-parse --verify 5c8d19b8fb10155bfae6dac665737e878ccfc0dd` and `git rev-parse --verify c63f900d2b7352d78495be20b5ce8cfeef45d360` in this repository.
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

base (merge-base)  5c8d19b8fb10155bfae6dac665737e878ccfc0dd

head               c63f900d2b7352d78495be20b5ce8cfeef45d360

Named refs at pin: origin/main ... HEAD

Read the diff:

git diff --find-renames 5c8d19b8fb10155bfae6dac665737e878ccfc0dd c63f900d2b7352d78495be20b5ce8cfeef45d360

Commits:
- c63f900d Eval: keep infraStop in compare, stop spawning on signal, clean cliDir on error
- 5c8d19b8 Merge pull request #226 from matemolnar8/t3/trim-tests
- 80124a18 Eval: a muse that exits before reading the key fails its trial, not the run
- bf9518c4 Eval: type the lost-trial infraStop as InfraStop
- 156a6aef Eval: a quota or login failure is a lost trial even after a review
- f469c027 Eval: a spent Muse window exits 2; a producer quota error stops the run even after a review
- 49c51314 Eval: a producer error is lost only when no review was checked; repeat lines name lost trials
- db136ce8 Tests: restore four guards the trim dropped
- 3f50b2f2 Bugbot: a lost trial changes the exit code
- 15f0cc07 Eval: delete the CLI snapshot when the run throws; compare reads runs without words
- 053cbf2a Eval: stop only on a spent quota; a bare 429 gets the producer retry
- 43544ab8 Eval: count a grader that timed out as a lost trial
- 307cd903 Cleanup: delete dead code that only tests kept alive
- 1fe0e681 Tests: drop tests that repeat the code, the types, or another test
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

`trialLost` in `result.ts` marks a trial lost on a quota or login stop, on a producer error that left no checked review, or on a grader run that did not finish. `runExitCode` exits 2 for any lost trial, and the run prints `trials N  ok A  failed B  lost C` after the totals. `runRubricGrader` now turns a grader timeout into an error status, so it counts as lost instead of passing.

Attention (contract):
A run with one lost trial and one failed expect now exits 2, not 1, so exit 1 alone no longer means a skill regression. The CI eval step fails on any nonzero code, so CI still goes red. A local script that tests for exactly 1 misses the new code.

[groups/lost-trials.md](groups/lost-trials.md)

### 02 Stop on quota or login (`infra-stop`)

`classifyInfraError` in `infra.ts` reads a failed producer or grader error, and `run.ts` starts no new trial after the first quota or login failure, then prints a `STOPPED:` line with the next step. Before a run that spends the Muse subscription, `checkMuseAllowance` refuses a spent window and the run exits 2.

Attention (risk):
Only spent-window wording stops the run: `quota exhausted`, `usage limit`, `5-hour limit`, `hit your limit`. A bare 429 or rate limit gets the producer's one retry instead. A provider that words a spent quota another way keeps the run going, and each later trial fails on its own.

Depends on:
- 01 Lost trials exit 2 (`lost-trials`)

[groups/infra-stop.md](groups/infra-stop.md)

### 03 Per-run CLI snapshot (`cli-snapshot`)

`snapshotCli` in `skill.ts` copies `dist/` and `package.json` to `eval/runs/<stamp>/cli/`, and every case runs that copy and exports its site from its `dist/ui`. The run deletes `cli/` at the end, also when it throws, unless `--keep`, and `summary.json` records `cliVersion`.

Attention (tradeoff):
Each run copies all of `dist/`, about 20 MB with the UI assets, before the first case. That costs disk and a second of start time per run, and in return a `pnpm build` during a run no longer changes cases in flight.

[groups/cli-snapshot.md](groups/cli-snapshot.md)

### 04 End agents on stop signals (`stop-signals`)

`spawnChild` in `children.ts` tracks every agent process, and `exitOnStopSignals` marks `isStopping()`, ignores duplicate signals, and sends SIGTERM then SIGKILL after 5 seconds before `run.ts` exits with 130 or 143. `run.ts` checks `isStopping()` so no retry, new case, or grader spawns during shutdown.

[groups/stop-signals.md](groups/stop-signals.md)

### 05 pnpm eval:compare (`compare`)

`compare.ts` parses two `summary.json` files with zod (including `infraStop`) and prints min, median, and max per case and for the run total, with lost trials counted apart. It refuses runs with a different case set, producer, effort, or grader unless `--force`.

[groups/compare.md](groups/compare.md)