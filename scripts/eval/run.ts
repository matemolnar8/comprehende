#!/usr/bin/env node

import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { exportStaticSite } from "../../src/api/snapshot.ts";
import { openReview } from "../../src/api/live.ts";
import { cmdValidate } from "../../src/cli/commands.ts";
import { git } from "../../src/git/exec.ts";
import { findPackageRoot } from "../../src/package-root.ts";
import { loadDocument } from "../../src/review/load.ts";
import { skillPaths } from "../../src/schema/skill-paths.ts";
import { EVAL_USAGE, parseEvalArgv } from "./args.ts";
import { listEvalCases, selectEvalCases, type EvalCase, type Rubric } from "./case.ts";
import { summarySchema } from "./compare.ts";
import { loadFrozenSourceValues, runDeterministicChecks } from "./checks.ts";
import { caseTmpRoot, evalCacheDir } from "./checkout.ts";
import { loadDotEnv } from "./env.ts";
import {
  addDetachedWorktree,
  CASE_BUNDLE,
  cloneCaseBundle,
  cloneCaseFromCache,
  thisRepoMirror,
} from "./clone.ts";
import { exitOnStopSignals, isStopping } from "./children.ts";
import { claimBullets, runRubricGrader } from "./graders.ts";
import { classifyInfraError, formatInfraStop, type InfraStop } from "./infra.ts";
import { checkMuseAllowance, contributorModel, runMuseCodeAgent } from "./musecode.ts";
import { parseGithubRepo } from "../pages-review.ts";
import { writeGradingPacket } from "./packet.ts";
import { producerModelId, producerPrompt, runProducer, type Producer } from "./producer.ts";
import {
  caseFailed,
  caseKey,
  formatBaselineDelta,
  formatCaseLine,
  formatRunTotals,
  formatTrialCounts,
  formatTrialTotals,
  producerFailureReason,
  runExitCode,
  writeCaseArtifacts,
  type CaseResult,
  type RunSummary,
} from "./result.ts";
import { writeEvalReport } from "./report.ts";
import { shareUiFiles, snapshotCli, snapshotSkill } from "./skill.ts";

/** A run either produces new reviews with one skill snapshot, or rescores saved reviews. */
type CaseMode =
  | { kind: "produce"; cliPath: string; skillMd: string }
  | { kind: "rescore"; dir: string };

export async function runEval(argv: string[]): Promise<number> {
  const request = parseEvalArgv(argv);
  if (request.kind === "help") {
    console.log(EVAL_USAGE);
    return 0;
  }
  if (request.kind === "error") {
    console.error(request.message);
    console.error(`\n${EVAL_USAGE}`);
    return 1;
  }
  const rescoreDir = request.rescore === undefined ? undefined : resolve(request.rescore);
  const packageRoot = findPackageRoot();
  await loadDotEnv(packageRoot);
  // The muse CLI login spends the subscription and is the default. Only an
  // explicit --use-api-key spends API credit; CI passes it. An empty key makes
  // muse use its CLI login.
  const apiKey =
    request.useApiKey && !request.cliLogin ? (process.env.MUSE_CODE_API_KEY ?? "") : "";
  if (request.useApiKey && !request.cliLogin && apiKey === "") {
    console.error(
      "--use-api-key set but MUSE_CODE_API_KEY is empty; refusing to spend the subscription instead",
    );
    return 1;
  }
  const gradersOn = request.graders;
  const casesDir = join(packageRoot, "eval/cases");
  const selected = selectEvalCases(await listEvalCases(casesDir), {
    ids: request.ids,
    tag: request.tag,
  });
  if (selected.length === 0) {
    console.error("no eval cases matched");
    return 1;
  }
  const producesWithMuse = rescoreDir === undefined && request.producer.agent === "muse";
  if (apiKey === "" && (producesWithMuse || gradersOn)) {
    const allowance = await checkMuseAllowance(packageRoot);
    console.error(allowance.message);
    if (!allowance.ok) {
      return 2;
    }
  }
  const stamp = new Date().toISOString().replaceAll(/[:.]/g, "-");
  const runDir = join(packageRoot, "eval/runs", stamp);
  await mkdir(runDir, { recursive: true });
  // A rescore without dist/ still runs the checks; only the exported site needs dist/ui.
  const cliDir = join(runDir, "cli");
  const cli = existsSync(join(packageRoot, "dist/cli/main.js"))
    ? await snapshotCli(packageRoot, cliDir)
    : undefined;
  let producedBy: ProducedBy;
  let runs: { item: (typeof selected)[number]; trial: number | undefined }[];
  let stop: InfraStop | undefined;
  let ran: (CaseResult | undefined)[];
  try {
    let mode: CaseMode;
    if (rescoreDir === undefined) {
      if (cli === undefined) {
        console.error("dist/cli/main.js is missing. Run pnpm build, or use pnpm eval.");
        return 1;
      }
      const source =
        request.skill === undefined ? skillPaths(packageRoot).nextSkill : resolve(request.skill);
      const skillDir = join(runDir, "skill");
      const skillTree = await snapshotSkill(source, skillDir, cli.cliPath);
      producedBy = {
        skillTree,
        skill: request.skill,
        cliVersion: cli.version,
        producerModel: contributorModel(producerModelId(request.producer)),
        producerEffort: request.producer.agent === "claude" ? request.producer.effort : undefined,
      };
      if (request.skill === undefined) {
        const committed = await git(packageRoot, ["rev-parse", "HEAD:skills-next/comprehende"], {
          allowFail: true,
        });
        if (committed.trim() !== skillTree) {
          console.error(
            "skills-next/comprehende has uncommitted edits. This run uses them. skillTree in summary.json is the tree of the edited copy.",
          );
        }
      }
      mode = { kind: "produce", cliPath: cli.cliPath, skillMd: join(skillDir, "SKILL.md") };
    } else {
      producedBy = await readProducedBy(rescoreDir);
      mode = { kind: "rescore", dir: rescoreDir };
    }
    const cacheDir = await evalCacheDir(packageRoot);
    runs = selected.flatMap((item) =>
      Array.from({ length: request.repeat }, (_, index) => ({
        item,
        trial: request.repeat > 1 ? index + 1 : undefined,
      })),
    );
    ran = await mapPool(
      runs,
      request.jobs,
      () => stop !== undefined || isStopping(),
      async ({ item, trial }) => {
        const result = await evalOneCase({
          packageRoot,
          runDir,
          cacheDir,
          spec: item.spec,
          trial,
          rubric: item.rubric,
          caseDir: item.dir,
          producer: request.producer,
          graderModel: request.graderModel,
          graders: gradersOn,
          apiKey,
          mode,
          uiRoot: cli?.uiRoot,
          keep: request.keep,
        });
        console.log(formatCaseLine(result));
        if (result.infraStop !== undefined && stop === undefined) {
          stop = result.infraStop;
          console.error(
            `${caseKey(result)} hit a ${stop.provider} ${stop.kind} failure. No new trials will start.`,
          );
        }
        return result;
      },
    );
  } finally {
    // The kept clones' resumed sessions may still run the snapshot.
    if (!request.keep) {
      await rm(cliDir, { recursive: true, force: true });
    }
  }
  const notRun =
    stop === undefined
      ? "not run"
      : `not run: the run stopped after a ${stop.provider} ${stop.kind} failure`;
  const cases = runs.map(
    ({ item, trial }, index): CaseResult =>
      ran[index] ?? {
        id: item.spec.id,
        trial,
        ok: false,
        durationMs: 0,
        tokens: 0,
        producerError: notRun,
      },
  );
  const summary: RunSummary = {
    stamp,
    ...producedBy,
    graderModel: contributorModel(request.graderModel),
    graders: gradersOn,
    cases,
  };
  if (request.repeat > 1) {
    for (const line of formatTrialTotals(cases)) {
      console.log(line);
    }
  }
  console.log(formatRunTotals(summary));
  console.log(formatTrialCounts(cases));
  await writeFile(join(runDir, "summary.json"), `${JSON.stringify(summary, null, 2)}\n`);
  const reportPath = await writeEvalReport(runDir, summary);
  console.error(`wrote ${reportPath}`);
  if (request.baseline !== undefined) {
    await printBaseline(request.baseline, summary);
  }
  if (request.json) {
    console.log(JSON.stringify(summary, null, 2));
  }
  if (stop !== undefined) {
    const skipped = ran.filter((result) => result === undefined).length;
    console.error(formatInfraStop(stop, apiKey !== "", skipped));
  }
  return runExitCode(cases);
}

/**
 * Like Promise.all over items, with at most `size` calls in flight. Keeps input order. Once
 * `stopped` returns true no new call starts, and each item that did not start is undefined.
 */
export async function mapPool<T, R>(
  items: readonly T[],
  size: number,
  stopped: () => boolean,
  fn: (item: T) => Promise<R>,
): Promise<(R | undefined)[]> {
  const queue = [...items.entries()];
  const out = Array.from(items, (): R | undefined => undefined);
  const worker = async (): Promise<void> => {
    for (let next = queue.shift(); next !== undefined && !stopped(); next = queue.shift()) {
      const [index, item] = next;
      out[index] = await fn(item);
    }
  };
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, worker));
  return out;
}

async function evalOneCase(opts: {
  packageRoot: string;
  runDir: string;
  cacheDir: string;
  spec: EvalCase;
  trial: number | undefined;
  rubric: Rubric;
  caseDir: string;
  producer: Producer;
  graderModel: string;
  graders: boolean;
  apiKey: string;
  mode: CaseMode;
  /** The snapshot's dist/ui, for the exported site. */
  uiRoot: string | undefined;
  keep: boolean;
}): Promise<CaseResult> {
  const started = Date.now();
  const result: CaseResult = {
    id: opts.spec.id,
    trial: opts.trial,
    ok: true,
    durationMs: 0,
    tokens: 0,
  };
  const key = caseKey(result);
  const caseOut = join(opts.runDir, key);
  await mkdir(caseOut, { recursive: true });
  const tmp = await mkdtemp(join(caseTmpRoot(), `comprehende-eval-${key}-`));
  const repoCwd = join(tmp, "repo");
  try {
    const bare = join(tmp, "repo.git");
    const bundle = join(opts.caseDir, CASE_BUNDLE);
    if (existsSync(bundle)) {
      await cloneCaseBundle({ bundle, dest: bare, base: opts.spec.base, repoUrl: opts.spec.repo });
    } else {
      await cloneCaseFromCache({
        cacheDir: opts.cacheDir,
        repoUrl: opts.spec.repo,
        localMirror: await thisRepoMirror(opts.packageRoot, opts.spec.repo),
        pr: opts.spec.pr,
        base: opts.spec.base,
        head: opts.spec.head,
        dest: bare,
      });
    }
    await addDetachedWorktree(bare, repoCwd, opts.spec.head);
    const sourcesDir = join(tmp, "sources");
    const reviewPath = join(tmp, "out/review.json");
    await mkdir(join(tmp, "out"), { recursive: true });
    const caseSources = join(opts.caseDir, "sources");
    if (existsSync(caseSources)) {
      await cp(caseSources, sourcesDir, { recursive: true });
    } else {
      await mkdir(sourcesDir);
    }
    if (opts.mode.kind === "rescore") {
      const saved = join(opts.mode.dir, key, "review.json");
      if (!existsSync(saved)) {
        result.producerError = `no saved review at ${saved}`;
      } else {
        await cp(saved, reviewPath);
      }
    } else {
      const prompt = producerPrompt({
        repoCwd,
        skillMd: opts.mode.skillMd,
        sourcesDir,
        outPath: reviewPath,
        base: opts.spec.base,
        head: opts.spec.head,
        cliPath: opts.mode.cliPath,
      });
      const addDirs = [tmp, dirname(opts.mode.skillMd)];
      const runProducerOnce = (): Promise<
        Awaited<ReturnType<typeof runProducer>> | { thrown: string }
      > =>
        runProducer({
          repoCwd,
          producer: opts.producer,
          apiKey: opts.apiKey,
          prompt,
          addDirs,
          keep: opts.keep,
        }).catch((error: unknown) => ({
          thrown: error instanceof Error ? error.message : String(error),
        }));
      const attemptError = (
        attempt: Awaited<ReturnType<typeof runProducerOnce>>,
      ): string | undefined => {
        if ("thrown" in attempt) {
          return attempt.thrown;
        }
        if (attempt.status !== "finished" || attempt.error !== undefined) {
          return attempt.error ?? `producer status ${attempt.status}`;
        }
        return undefined;
      };
      let producer = await runProducerOnce();
      // Retry once when the agent run itself failed and wrote no review, unless the failure
      // was a quota or login error, which a retry only repeats.
      // Validate and size gates still fail the case without a retry.
      const firstError = attemptError(producer);
      if (
        !isStopping() &&
        firstError !== undefined &&
        !existsSync(reviewPath) &&
        classifyInfraError(opts.producer.agent, firstError) === undefined
      ) {
        console.error(`${key} producer attempt 1 failed, retrying once`);
        producer = await runProducerOnce();
      }
      const producerError = attemptError(producer);
      if (producerError !== undefined) {
        result.infraStop = classifyInfraError(opts.producer.agent, producerError);
      }
      if ("thrown" in producer) {
        result.producerError = producer.thrown;
      } else {
        result.producer = producer;
        await writeFile(join(caseOut, "producer.md"), producer.text);
        if (producer.status !== "finished" || producer.error !== undefined) {
          result.producerError = producer.error ?? `producer status ${producer.status}`;
        } else if (!existsSync(reviewPath)) {
          result.producerError = `producer did not write ${reviewPath}`;
        }
      }
      if (result.producerError !== undefined) {
        console.error(`${key} producer FAIL: ${producerFailureReason(result.producerError)}`);
      }
    }

    if (existsSync(reviewPath)) {
      await cp(reviewPath, join(caseOut, "review.json"));
      try {
        await cmdValidate(repoCwd, reviewPath);
      } catch (error) {
        result.validateError = error instanceof Error ? error.message : String(error);
      }
      let document: Awaited<ReturnType<typeof loadDocument>> | undefined;
      let frozen: unknown[] = [];
      try {
        document = await loadDocument(reviewPath);
        result.document = { title: document.title, size: document.size, why: document.why };
        frozen = await loadFrozenSourceValues(sourcesDir);
        result.checks = await runDeterministicChecks({
          cwd: repoCwd,
          document,
          expect: opts.spec.expect,
          frozen,
          repo: parseGithubRepo(opts.spec.repo),
        });
      } catch (error) {
        result.validateError ??= error instanceof Error ? error.message : String(error);
      }
      if (document !== undefined && result.infraStop === undefined && !isStopping()) {
        const doc = document;
        const gradeTask = async (): Promise<string | undefined> => {
          if (!opts.graders) {
            return undefined;
          }
          try {
            const ctx = await openReview(repoCwd, doc);
            const packetPath = join(caseOut, "packet.md");
            const packet = await writeGradingPacket(ctx, frozen, packetPath);
            const bullets = claimBullets(doc);
            const rubricSize =
              opts.rubric.must.length + opts.rubric.good.length + opts.rubric.mustNot.length;
            if (rubricSize + bullets.length > 0) {
              const rubric = await runRubricGrader({
                repoCwd,
                model: opts.graderModel,
                apiKey: opts.apiKey,
                rubric: opts.rubric,
                bullets,
                packet,
                runAgent: runMuseCodeAgent,
              });
              result.rubric = rubric;
              if (rubric.run.status !== "finished") {
                result.infraStop ??= classifyInfraError("muse", rubric.run.error ?? "");
              }
              await writeFile(join(caseOut, "rubric.json"), `${JSON.stringify(rubric, null, 2)}\n`);
            }
            return undefined;
          } catch (error) {
            return error instanceof Error ? error.message : String(error);
          }
        };
        const exportTask = async (): Promise<string | undefined> => {
          if (opts.uiRoot === undefined) {
            return undefined;
          }
          try {
            const site = join(caseOut, "site");
            await exportStaticSite({
              cwd: repoCwd,
              dataPath: reviewPath,
              outDir: site,
              uiRoot: opts.uiRoot,
            });
            await shareUiFiles(opts.uiRoot, site);
            result.site = site;
            return undefined;
          } catch (error) {
            return error instanceof Error ? error.message : String(error);
          }
        };
        const errors = (await Promise.all([gradeTask(), exportTask()])).filter(
          (msg): msg is string => msg !== undefined,
        );
        if (errors.length > 0) {
          result.artifactError = errors.join("; ");
        }
      }
    }
  } catch (error) {
    result.producerError ??= error instanceof Error ? error.message : String(error);
  } finally {
    if (opts.keep) {
      result.clone = repoCwd;
    } else {
      await rm(tmp, { recursive: true, force: true });
    }
  }
  result.ok = !caseFailed(result);
  result.tokens = (result.producer?.tokens ?? 0) + (result.rubric?.run.tokens ?? 0);
  result.durationMs = Date.now() - started;
  await writeCaseArtifacts(caseOut, result, {});
  return result;
}

async function readSummary(runDir: string) {
  return summarySchema.parse(
    JSON.parse(await readFile(join(resolve(runDir), "summary.json"), "utf8")),
  );
}

type ProducedBy = Pick<
  RunSummary,
  "skillTree" | "skill" | "cliVersion" | "producerModel" | "producerEffort"
>;

/** What wrote the saved reviews of a run. A run killed before its end has reviews but no summary. */
export async function readProducedBy(runDir: string): Promise<ProducedBy> {
  if (!existsSync(join(resolve(runDir), "summary.json"))) {
    return { skillTree: "unknown", producerModel: "unknown" };
  }
  const { skillTree, skill, cliVersion, producerModel, producerEffort } = await readSummary(runDir);
  return { skillTree, skill, cliVersion, producerModel, producerEffort };
}

async function printBaseline(baselineDir: string, summary: RunSummary): Promise<void> {
  let previous;
  try {
    previous = await readSummary(baselineDir);
  } catch (error) {
    console.error(
      `baseline summary in ${baselineDir} is unreadable: ${error instanceof Error ? error.message : String(error)}`,
    );
    return;
  }
  const byKey = new Map(previous.cases.map((item) => [caseKey(item), item]));
  console.log("baseline deltas");
  for (const item of summary.cases) {
    const line = formatBaselineDelta(item, byKey.get(caseKey(item)));
    if (line !== undefined) {
      console.log(line);
    }
  }
}

if (import.meta.main) {
  exitOnStopSignals();
  process.exitCode = await runEval(process.argv.slice(2));
}
