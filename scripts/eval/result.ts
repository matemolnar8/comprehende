import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { ReviewDocument } from "../../src/schema/types.ts";
import type { DeterministicReport } from "./checks.ts";
import type { InfraStop } from "./infra.ts";
import { isCliHuntCall, type AgentRunResult } from "./musecode.ts";
import { rubricCounts, type RubricCounts, type RubricResult } from "./graders.ts";
import { firstValidateErrorLine, formatCommandCounts, sumCommandCounts } from "./telemetry.ts";

export type CaseResult = {
  id: string;
  /** 1-based, set only when the run repeats each case. */
  trial?: number;
  ok: boolean;
  durationMs: number;
  tokens: number;
  producer?: AgentRunResult;
  producerError?: string;
  validateError?: string;
  artifactError?: string;
  document?: Pick<ReviewDocument, "title" | "size" | "why">;
  checks?: DeterministicReport;
  rubric?: RubricResult;
  site?: string;
  /** The producer's cwd, kept by --keep. Resume its session from here. */
  clone?: string;
  /** A quota or login failure of the producer or grader. The run starts no new trials after one. */
  infraStop?: InfraStop;
};

export type RunSummary = {
  stamp: string;
  /** Git tree hash of the skill snapshot every case ran with. */
  skillTree: string;
  /** The --skill folder, when the run did not use skills-next/comprehende. */
  skill?: string;
  /** package.json version of the CLI snapshot the producer ran. Older runs lack it. */
  cliVersion?: string;
  producerModel: string;
  producerEffort?: string;
  graderModel: string;
  graders: boolean;
  cases: CaseResult[];
};

/** Names the case folder in the run dir, and the case in printed lines and the report. */
export function caseKey(result: Pick<CaseResult, "id" | "trial">): string {
  return result.trial === undefined ? result.id : `${result.id}.t${result.trial}`;
}

type Outcome = {
  producerError?: string;
  validateError?: string;
  checks?: { failures: readonly unknown[] };
  rubric?: { run: { status: string } };
  infraStop?: InfraStop;
};

export function caseFailed(result: Outcome): boolean {
  if (result.producerError !== undefined || result.validateError !== undefined) {
    return true;
  }
  return (result.checks?.failures.length ?? 0) > 0;
}

/**
 * A lost trial measured nothing: a quota or login failure, a producer error that left no review
 * to check, or a grader run that did not finish. A failed expect is a measurement, not a loss.
 */
export function trialLost(result: Outcome): boolean {
  return (
    result.infraStop !== undefined ||
    (result.producerError !== undefined && result.checks === undefined) ||
    (result.rubric !== undefined && result.rubric.run.status !== "finished")
  );
}

/** 2 when a trial measured nothing, so a quota or login failure never reads as a skill failure; 1 when an expect failed. */
export function runExitCode(cases: readonly Outcome[]): number {
  if (cases.some(trialLost)) {
    return 2;
  }
  return cases.some(caseFailed) ? 1 : 0;
}

export function formatTrialCounts(cases: readonly Outcome[]): string {
  const lost = cases.filter(trialLost).length;
  const failed = cases.filter((item) => caseFailed(item) && !trialLost(item)).length;
  return `trials ${cases.length}  ok ${cases.length - failed - lost}  failed ${failed}  lost ${lost}`;
}

const REASON_MAX = 120;

export function producerFailureReason(error: string): string {
  const firstLine = (error.split("\n")[0] ?? "").trim();
  return firstLine.length > REASON_MAX ? `${firstLine.slice(0, REASON_MAX)}...` : firstLine;
}

export function formatCaseLine(result: CaseResult): string {
  const bits = [caseKey(result)];
  if (result.producerError !== undefined) {
    bits.push(`producer FAIL: ${producerFailureReason(result.producerError)}`);
  } else {
    bits.push(result.validateError === undefined ? "validate ok" : "validate FAIL");
  }
  const checks = result.checks;
  if (checks !== undefined) {
    bits.push(failed(checks, "sources") ? "sources FAIL" : "sources ok");
    bits.push(failed(checks, "why") ? `why ${checks.why} FAIL` : `why ${checks.why}`);
    bits.push(failed(checks, "parts") ? `parts ${checks.parts} FAIL` : `parts ${checks.parts}`);
    bits.push(
      failed(checks, "groups") ? `groups ${checks.groups} FAIL` : `groups ${checks.groups}`,
    );
    bits.push(failed(checks, "size") ? `size ${checks.size} FAIL` : `size ${checks.size}`);
    bits.push(`together ${checks.togetherOk}/${checks.togetherTotal}`);
    bits.push(`apart ${checks.apartOk}/${checks.apartTotal}`);
    if (checks.partsTogetherTotal > 0) {
      bits.push(`partsTogether ${checks.partsTogetherOk}/${checks.partsTogetherTotal}`);
    }
    if (checks.partsApartTotal > 0) {
      bits.push(`partsApart ${checks.partsApartOk}/${checks.partsApartTotal}`);
    }
    if (failed(checks, "worktree")) {
      bits.push("worktree dirty");
    }
    if (checks.lints.length > 0) {
      bits.push(`lint ${checks.lints.length}`);
    }
    bits.push(`words ${checks.words}`);
  }
  if (result.rubric !== undefined) {
    bits.push(...rubricBits(result.rubric));
  }
  if (result.artifactError !== undefined) {
    bits.push("artifact FAIL");
  }
  if (result.producer !== undefined) {
    bits.push(`${result.producer.steps} steps`);
  }
  bits.push(formatDuration(result.durationMs));
  bits.push(formatTokens(result.tokens));
  if (result.producer !== undefined) {
    if (result.producer.costUsd !== undefined) {
      bits.push(`producer $${result.producer.costUsd.toFixed(2)}`);
    }
    if (result.producer.reasoningTokens !== undefined) {
      bits.push(`reasoning ${formatTokens(result.producer.reasoningTokens)}`);
    }
    bits.push(
      `producer ${formatTokens(result.producer.tokens)}`,
      ...efficiencyBits(
        result.producer.toolCalls.length,
        result.producer.inputTokens ?? 0,
        result.producer.cacheReadTokens ?? 0,
        result.producer.outputTokens ?? 0,
      ),
    );
    if (result.producer.commands !== undefined) {
      bits.push(...formatCommandCounts(result.producer.commands));
    }
    const validateErrors = result.producer.validateErrors;
    if (validateErrors !== undefined && validateErrors.length > 0) {
      const first = validateErrors[0] ?? "";
      bits.push(`val-fail ${validateErrors.length}: ${firstValidateErrorLine(first)}`);
    }
  }
  if (result.rubric !== undefined) {
    bits.push(`grader ${formatTokens(result.rubric.run.tokens)}`);
    bits.push(`grader-tools ${result.rubric.run.toolCalls.length}`);
  }
  return bits.join("  ");
}

export type BaselineCase = Outcome & {
  id: string;
  trial?: number;
  checks?: { words?: number; failures: readonly unknown[] };
  rubric?: {
    run: { status: string };
    output: {
      must: readonly { yes: boolean }[];
      good: readonly { yes: boolean }[];
      mustNot: readonly { yes: boolean }[];
      bullets: readonly { holds: boolean }[];
    };
  };
};

export function formatBaselineDelta(
  current: CaseResult,
  previous: BaselineCase | undefined,
): string | undefined {
  if (previous === undefined) {
    return `${caseKey(current)}  new`;
  }
  const bits: string[] = [];
  if (caseFailed(current) !== caseFailed(previous)) {
    bits.push(caseFailed(current) ? "now FAIL" : "now ok");
  }
  const curFail = current.checks?.failures.length ?? 0;
  const prevFail = previous.checks?.failures.length ?? 0;
  if (curFail !== prevFail) {
    bits.push(`checks ${prevFail}->${curFail}`);
  }
  const curWords = current.checks?.words;
  const prevWords = previous.checks?.words;
  if (curWords !== undefined && prevWords !== undefined && curWords !== prevWords) {
    bits.push(`words ${prevWords}->${curWords}`);
  }
  if (current.rubric !== undefined && previous.rubric !== undefined) {
    const cur = rubricCounts(current.rubric.output);
    const prev = rubricCounts(previous.rubric.output);
    for (const key of ["must", "good", "mustNot"] as const) {
      if (cur[key].yes !== prev[key].yes) {
        bits.push(`${key} ${prev[key].yes}->${cur[key].yes}/${cur[key].total}`);
      }
    }
    if (cur.bullets.holds !== prev.bullets.holds || cur.bullets.total !== prev.bullets.total) {
      bits.push(
        `bullets ${prev.bullets.holds}/${prev.bullets.total}->${cur.bullets.holds}/${cur.bullets.total}`,
      );
    }
  }
  if (bits.length === 0) {
    return undefined;
  }
  return `${caseKey(current)}  ${bits.join("  ")}`;
}

/** One line per case of a repeated run: passes out of trials, and which trials failed or were lost. */
export function formatTrialTotals(cases: readonly CaseResult[]): string[] {
  const byId = Map.groupBy(cases, (item) => item.id);
  return [...byId].map(([id, trials]) => {
    const names = (keep: (item: CaseResult) => boolean): string[] =>
      trials.filter(keep).map((item) => `t${item.trial ?? 1}`);
    const lost = names(trialLost);
    const failed = names((item) => caseFailed(item) && !trialLost(item));
    const passed = trials.length - lost.length - failed.length;
    return [
      `${id}  pass ${passed}/${trials.length}`,
      ...(failed.length === 0 ? [] : [`failed ${failed.join(" ")}`]),
      ...(lost.length === 0 ? [] : [`lost ${lost.join(" ")}`]),
    ].join("  ");
  });
}

export async function writeCaseArtifacts(
  dir: string,
  result: CaseResult,
  extras: Record<string, string>,
): Promise<void> {
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "result.json"), `${JSON.stringify(result, null, 2)}\n`);
  for (const [name, body] of Object.entries(extras)) {
    await writeFile(join(dir, name), body);
  }
}

function failed(report: DeterministicReport, check: string): boolean {
  return report.failures.some((item) => item.check === check);
}

function rubricBits(rubric: RubricResult): string[] {
  if (rubric.parseError !== undefined) {
    return ["rubric parse FAIL"];
  }
  return formatRubricCounts(rubricCounts(rubric.output));
}

export function formatRubricCounts(counts: RubricCounts): string[] {
  return [
    `must ${counts.must.yes}/${counts.must.total}`,
    `good ${counts.good.yes}/${counts.good.total}`,
    `mustNot ${counts.mustNot.yes}/${counts.mustNot.total}`,
    `bullets ${counts.bullets.holds}/${counts.bullets.total} true`,
  ];
}

export function formatDuration(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 60) {
    return `${seconds}s`;
  }
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${minutes}m${String(rest).padStart(2, "0")}s`;
}

export function formatTokens(tokens: number): string {
  if (tokens < 1000) {
    return `${tokens} tok`;
  }
  return `${Math.round(tokens / 1000)}k tok`;
}

export function formatRunTotals(summary: RunSummary): string {
  const producerTokens = sum(summary.cases, (item) => item.producer?.tokens ?? 0);
  const graderTokens = sum(summary.cases, (item) => item.rubric?.run.tokens ?? 0);
  const producerHunt = sum(
    summary.cases,
    (item) => item.producer?.toolCalls.filter(isCliHuntCall).length ?? 0,
  );
  const producerTools = sum(summary.cases, (item) => item.producer?.toolCalls.length ?? 0);
  const producerInput = sum(summary.cases, (item) => item.producer?.inputTokens ?? 0);
  const producerCacheRead = sum(summary.cases, (item) => item.producer?.cacheReadTokens ?? 0);
  const producerOutput = sum(summary.cases, (item) => item.producer?.outputTokens ?? 0);
  const graderTools = sum(summary.cases, (item) => item.rubric?.run.toolCalls.length ?? 0);
  const producerCost = sum(summary.cases, (item) => item.producer?.costUsd ?? 0);
  const commandTotals = sumCommandCounts(summary.cases.map((item) => item.producer?.commands));
  const totalValidateErrors = sum(
    summary.cases,
    (item) => item.producer?.validateErrors?.length ?? 0,
  );
  const bits = [
    "total",
    `words ${sum(summary.cases, (item) => item.checks?.words ?? 0)}`,
    formatTokens(producerTokens + graderTokens),
    `producer ${formatTokens(producerTokens)}`,
    ...(producerCost > 0 ? [`producer $${producerCost.toFixed(2)}`] : []),
    ...efficiencyBits(producerTools, producerInput, producerCacheRead, producerOutput),
    `graders ${formatTokens(graderTokens)}`,
    `cli-hunt ${producerHunt}/${producerTools} producer tools`,
    `grader-tools ${graderTools}`,
    ...(commandTotals === undefined ? [] : formatCommandCounts(commandTotals)),
    ...(totalValidateErrors > 0 ? [`val-fail ${totalValidateErrors}`] : []),
  ];
  return bits.join("  ");
}

function efficiencyBits(tools: number, input: number, cacheRead: number, output: number): string[] {
  return [
    `producer-tools ${tools}`,
    `input ${formatTokens(input)}`,
    `cache-read ${formatTokens(cacheRead)}`,
    `output ${formatTokens(output)}`,
  ];
}

function sum<T>(items: readonly T[], value: (item: T) => number): number {
  return items.reduce((total, item) => total + value(item), 0);
}
