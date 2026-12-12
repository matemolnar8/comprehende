#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import * as z from "zod";
import { infraStopSchema } from "./infra.ts";
import { caseFailed, formatDuration, formatTokens, trialLost } from "./result.ts";
import { SHELL_COMMAND_KINDS, type CommandCounts } from "./telemetry.ts";

export const COMPARE_USAGE = `Usage: pnpm eval:compare <runDirA> <runDirB> [--force]

Compare two eval runs (eval/runs/<stamp>) from their summary.json. Pools the --repeat trials of each case and prints min/median/max per case and for the run total. Lost trials (no review, or a grader run that did not finish) are counted, not scored.

Refuses when the runs differ in case set, producer model or effort, or grader model. Pass --force when that difference is what you compare.
`;

const verdict = z.object({ yes: z.boolean() });

const commandCountsSchema: z.ZodType<CommandCounts> = z.object(
  Object.fromEntries(
    SHELL_COMMAND_KINDS.map((kind) => [kind, z.number().int().nonnegative()]),
  ) as Record<(typeof SHELL_COMMAND_KINDS)[number], z.ZodNumber>,
);

/** The parts of result.ts CaseResult that compare reads. */
const trialSchema = z.object({
  id: z.string(),
  trial: z.number().int().optional(),
  durationMs: z.number(),
  tokens: z.number(),
  producer: z
    .object({
      steps: z.number().int().nonnegative().optional(),
      commands: commandCountsSchema.optional(),
      validateErrors: z.array(z.string()).optional(),
    })
    .optional(),
  producerError: z.string().optional(),
  validateError: z.string().optional(),
  infraStop: infraStopSchema.optional(),
  checks: z.object({ words: z.number().optional(), failures: z.array(z.unknown()) }).optional(),
  rubric: z
    .object({
      run: z.object({ status: z.string() }),
      parseError: z.string().optional(),
      output: z.object({
        must: z.array(verdict),
        good: z.array(verdict),
        mustNot: z.array(verdict),
        bullets: z.array(z.object({ holds: z.boolean() })),
      }),
    })
    .optional(),
});

/** The parts of result.ts RunSummary that compare reads. */
export const summarySchema = z.object({
  stamp: z.string(),
  skillTree: z.string(),
  skill: z.string().optional(),
  cliVersion: z.string().optional(),
  producerModel: z.string(),
  producerEffort: z.string().optional(),
  graderModel: z.string(),
  graders: z.boolean(),
  cases: z.array(trialSchema),
});

type Summary = z.infer<typeof summarySchema>;
type Trial = z.infer<typeof trialSchema>;

type Metric = {
  name: string;
  value: (trial: Trial) => number | undefined;
  format: (value: number) => string;
  /** The item count a score is out of, such as the number of must items. */
  of?: (trial: Trial) => number | undefined;
};

const yes = (items: readonly { yes: boolean }[]): number => items.filter((item) => item.yes).length;
const graded = (trial: Trial): NonNullable<Trial["rubric"]>["output"] | undefined =>
  trial.rubric?.parseError === undefined ? trial.rubric?.output : undefined;
const plain = (value: number): string => String(Math.round(value * 10) / 10);

const METRICS: Metric[] = [
  {
    name: "must",
    value: (t) => mapDefined(graded(t), (o) => yes(o.must)),
    of: (t) => graded(t)?.must.length,
    format: plain,
  },
  {
    name: "good",
    value: (t) => mapDefined(graded(t), (o) => yes(o.good)),
    of: (t) => graded(t)?.good.length,
    format: plain,
  },
  {
    name: "mustNot",
    value: (t) => mapDefined(graded(t), (o) => yes(o.mustNot)),
    of: (t) => graded(t)?.mustNot.length,
    format: plain,
  },
  {
    name: "falseBullets",
    value: (t) => mapDefined(graded(t), (o) => o.bullets.filter((b) => !b.holds).length),
    format: plain,
  },
  { name: "words", value: (t) => t.checks?.words, format: plain },
  { name: "steps", value: (t) => t.producer?.steps, format: plain },
  { name: "pregroup", value: (t) => t.producer?.commands?.pregroup, format: plain },
  { name: "show", value: (t) => t.producer?.commands?.showBatch, format: plain },
  { name: "show-target", value: (t) => t.producer?.commands?.showTarget, format: plain },
  { name: "grep", value: (t) => t.producer?.commands?.grep, format: plain },
  { name: "validate", value: (t) => t.producer?.commands?.validate, format: plain },
  {
    name: "val-fail",
    value: (t) =>
      t.producer?.validateErrors !== undefined
        ? t.producer.validateErrors.length
        : t.producer?.commands !== undefined
          ? 0
          : undefined,
    format: plain,
  },
  {
    name: "tokens",
    value: (t) => t.tokens,
    format: (v) => formatTokens(Math.round(v)).replace(" tok", ""),
  },
  { name: "time", value: (t) => t.durationMs, format: formatDuration },
];

function mapDefined<T, R>(value: T | undefined, fn: (value: T) => R): R | undefined {
  return value === undefined ? undefined : fn(value);
}

export type Spread = { min: number; median: number; max: number };

export function spread(values: readonly number[]): Spread | undefined {
  if (values.length === 0) {
    return undefined;
  }
  const sorted = values.toSorted((a, b) => a - b);
  const at = (index: number): number => sorted[index] ?? 0;
  const mid = sorted.length / 2;
  const median = Number.isInteger(mid) ? (at(mid - 1) + at(mid)) / 2 : at(Math.floor(mid));
  return { min: at(0), median, max: at(sorted.length - 1) };
}

/** Why two runs do not measure the same thing. Each line is a refusal unless --force. */
export function compareProblems(a: Summary, b: Summary): string[] {
  const problems: string[] = [];
  const idsA = new Set(a.cases.map((item) => item.id));
  const idsB = new Set(b.cases.map((item) => item.id));
  const onlyA = [...idsA].filter((id) => !idsB.has(id));
  const onlyB = [...idsB].filter((id) => !idsA.has(id));
  if (onlyA.length > 0 || onlyB.length > 0) {
    problems.push(
      `case sets differ: only in A ${onlyA.join(" ") || "-"}; only in B ${onlyB.join(" ") || "-"}`,
    );
  }
  const same = (name: string, left: string | undefined, right: string | undefined): void => {
    if (left !== right) {
      problems.push(`${name} differs: A ${left ?? "-"}, B ${right ?? "-"}`);
    }
  };
  same("producer model", a.producerModel, b.producerModel);
  same("producer effort", a.producerEffort, b.producerEffort);
  if (a.graders !== b.graders) {
    problems.push(`graders differ: A ${a.graders ? "on" : "off"}, B ${b.graders ? "on" : "off"}`);
  } else if (a.graders) {
    same("grader model", a.graderModel, b.graderModel);
  }
  return problems;
}

/** Scored trials of these cases, lost ones left out. */
function scored(summary: Summary, ids: readonly string[]): Trial[] {
  return summary.cases.filter((item) => ids.includes(item.id) && !trialLost(item));
}

function lostCount(summary: Summary, ids: readonly string[]): number {
  return summary.cases.filter((item) => ids.includes(item.id) && trialLost(item)).length;
}

function passCell(trials: readonly Trial[]): string {
  return `${trials.filter((item) => !caseFailed(item)).length}/${trials.length}`;
}

function spreadCell(values: readonly number[], metric: Metric, of: number | undefined): string {
  const pooled = spread(values);
  if (pooled === undefined) {
    return "-";
  }
  const cell = [pooled.min, pooled.median, pooled.max].map(metric.format).join("/");
  return of === undefined ? cell : `${cell} of ${of}`;
}

function caseCells(trials: readonly Trial[], metric: Metric): string {
  const values = trials.map(metric.value).filter((value) => value !== undefined);
  const of = trials.map((item) => metric.of?.(item)).find((value) => value !== undefined);
  return spreadCell(values, metric, of);
}

/**
 * Run totals over the cases both runs have: the k-th scored trial of every case summed, for each k that every case reaches.
 * Trials are independent, so a lost t2 in one case and a lost t3 in another still leave two totals.
 */
function totalCells(summary: Summary, ids: readonly string[], metric: Metric): string {
  const perCase = ids.map((id) =>
    scored(summary, [id])
      .map((trial) => ({ value: metric.value(trial), of: metric.of?.(trial) }))
      .filter((item) => item.value !== undefined),
  );
  const complete = Math.min(...perCase.map((items) => items.length));
  if (perCase.length === 0 || complete === 0) {
    return "-";
  }
  const totals = Array.from({ length: complete }, (_, k) =>
    perCase.reduce((total, items) => total + (items[k]?.value ?? 0), 0),
  );
  const of =
    metric.of === undefined
      ? undefined
      : perCase.reduce((total, items) => total + (items[0]?.of ?? 0), 0);
  return spreadCell(totals, metric, of);
}

export function compareLines(a: Summary, b: Summary): string[] {
  const ids = [...new Set([...a.cases, ...b.cases].map((item) => item.id))];
  const header = ["case", "metric", "A min/med/max", "B min/med/max"];
  const rows: string[][] = [header];
  const metrics = METRICS.filter((metric) =>
    [...a.cases, ...b.cases].some((item) => metric.value(item) !== undefined),
  );
  for (const id of ids) {
    const left = scored(a, [id]);
    const right = scored(b, [id]);
    rows.push([id, "pass", passCell(left), passCell(right)]);
    for (const metric of metrics) {
      rows.push([id, metric.name, caseCells(left, metric), caseCells(right, metric)]);
    }
    rows.push([id, "lost", String(lostCount(a, [id])), String(lostCount(b, [id]))]);
  }
  const shared = ids.filter(
    (id) => a.cases.some((item) => item.id === id) && b.cases.some((item) => item.id === id),
  );
  rows.push(["total", "pass", passCell(scored(a, shared)), passCell(scored(b, shared))]);
  for (const metric of metrics) {
    rows.push(["total", metric.name, totalCells(a, shared, metric), totalCells(b, shared, metric)]);
  }
  rows.push(["total", "lost", String(lostCount(a, shared)), String(lostCount(b, shared))]);
  const widths = header.map((_, col) => Math.max(...rows.map((row) => row[col]?.length ?? 0)));
  return rows.map((row) =>
    row
      .map((cell, col) => cell.padEnd(widths[col] ?? 0))
      .join("  ")
      .trimEnd(),
  );
}

function describeRun(label: string, dir: string, summary: Summary): string {
  const skill = summary.skill === undefined ? "" : ` from ${summary.skill}`;
  const effort = summary.producerEffort === undefined ? "" : ` ${summary.producerEffort}`;
  const grader = summary.graders ? `grader ${summary.graderModel}` : "graders off";
  return `${label} ${dir}  skill ${summary.skillTree.slice(0, 7)}${skill}  cli ${summary.cliVersion ?? "unknown"}  producer ${summary.producerModel}${effort}  ${grader}  ${summary.cases.length} trials`;
}

async function readRun(dir: string): Promise<Summary> {
  const path = join(resolve(dir), "summary.json");
  return summarySchema.parse(JSON.parse(await readFile(path, "utf8")));
}

export async function runCompare(argv: readonly string[]): Promise<number> {
  const args = argv.filter((arg) => arg !== "--");
  if (args.includes("-h") || args.includes("--help")) {
    console.log(COMPARE_USAGE);
    return 0;
  }
  const force = args.includes("--force");
  const dirs = args.filter((arg) => arg !== "--force");
  const [dirA, dirB] = dirs;
  if (dirs.length !== 2 || dirA === undefined || dirB === undefined) {
    console.error(COMPARE_USAGE);
    return 1;
  }
  const [a, b] = await Promise.all([readRun(dirA), readRun(dirB)]);
  console.log(describeRun("A", dirA, a));
  console.log(describeRun("B", dirB, b));
  const problems = compareProblems(a, b);
  for (const problem of problems) {
    console.error(`${force ? "WARNING" : "REFUSED"}: ${problem}`);
  }
  if (problems.length > 0 && !force) {
    console.error(
      "The runs do not measure the same thing. Pass --force when that difference is what you compare.",
    );
    return 1;
  }
  for (const line of compareLines(a, b)) {
    console.log(line);
  }
  return 0;
}

if (import.meta.main) {
  process.exitCode = await runCompare(process.argv.slice(2));
}
