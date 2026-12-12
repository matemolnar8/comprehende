import assert from "node:assert/strict";
import { describe, it } from "vite-plus/test";
import {
  formatCaseLine,
  formatRunTotals,
  formatTrialCounts,
  runExitCode,
  trialLost,
  type CaseResult,
  type RunSummary,
} from "./result.ts";

const ok = {};
const failedExpect = { checks: { failures: [{ check: "size" }] } };
const noReview = { producerError: "API error 429: Subscription quota exhausted" };
const erroredWithReview = { producerError: "exited 1", checks: { failures: [{ check: "size" }] } };
const quotaWithReview = {
  ...erroredWithReview,
  infraStop: { provider: "muse", kind: "quota", error: "quota exhausted" },
} as const;
const graderLost = { rubric: { run: { status: "error" } } };

describe("lost trials", () => {
  it("counts a producer error or an unfinished grader as lost, a failed expect as failed", () => {
    assert.equal(trialLost(noReview), true);
    assert.equal(trialLost(graderLost), true);
    assert.equal(trialLost(failedExpect), false);
    assert.equal(trialLost(erroredWithReview), false);
    assert.equal(trialLost(quotaWithReview), true);
    assert.equal(
      formatTrialCounts([ok, failedExpect, noReview, graderLost]),
      "trials 4  ok 1  failed 1  lost 2",
    );
  });

  it("exits 2 on any lost trial, 1 on a failed expect, 0 otherwise", () => {
    assert.equal(runExitCode([ok, failedExpect, noReview]), 2);
    assert.equal(runExitCode([ok, graderLost]), 2);
    assert.equal(runExitCode([ok, failedExpect]), 1);
    assert.equal(runExitCode([ok, { rubric: { run: { status: "finished" } } }]), 0);
  });
});

function makeCase(overrides: Partial<CaseResult> = {}): CaseResult {
  return {
    id: "comprehende-50",
    ok: true,
    durationMs: 30_000,
    tokens: 2000,
    producer: {
      text: "done",
      status: "finished",
      durationMs: 25_000,
      tokens: 2000,
      inputTokens: 1500,
      cacheReadTokens: 400,
      outputTokens: 100,
      steps: 5,
      toolCalls: [{ name: "shell", detail: "pregroup" }],
    },
    ...overrides,
  };
}

function makeSummary(cases: CaseResult[]): RunSummary {
  return {
    stamp: "2026-12-12T00-00-00-000Z",
    skillTree: "abcdef1234567",
    producerModel: "muse-spark-1.3-contributor",
    graderModel: "muse-ember-1.0",
    graders: false,
    cases,
  };
}

describe("command telemetry formatting", () => {
  it("omits telemetry tokens on legacy CaseResult and RunSummary without commands", () => {
    const legacy = makeCase();
    const caseLine = formatCaseLine(legacy);
    assert.doesNotMatch(caseLine, /\bpregroup\b|\bval\b|\bval-fail\b/);

    const totals = formatRunTotals(makeSummary([legacy]));
    assert.doesNotMatch(totals, /\bpregroup\b|\bval\b|\bval-fail\b/);
  });

  it("surfaces command counts and first validate error on case line and run totals", () => {
    const c1 = makeCase({
      id: "case-a",
      producer: {
        ...makeCase().producer!,
        commands: {
          pregroup: 1,
          showBatch: 2,
          showTarget: 1,
          grep: 1,
          validate: 2,
          other: 1,
        },
        validateErrors: ["Exit code 1\nUnassigned hunks: src/a.ts@1+1"],
      },
    });
    const c2 = makeCase({
      id: "case-b",
      producer: {
        ...makeCase().producer!,
        commands: {
          pregroup: 1,
          showBatch: 0,
          showTarget: 0,
          grep: 0,
          validate: 1,
          other: 0,
        },
      },
    });

    const line1 = formatCaseLine(c1);
    assert.match(
      line1,
      /pregroup 1  show 2  show-target 1  grep 1  val 2  other 1  val-fail 1: Unassigned hunks: src\/a\.ts@1\+1/,
    );

    const line2 = formatCaseLine(c2);
    assert.match(line2, /pregroup 1  show 0  grep 0  val 1$/);
    assert.doesNotMatch(line2, /show-target|other|val-fail/);

    const totals = formatRunTotals(makeSummary([c1, c2]));
    assert.match(totals, /pregroup 2  show 2  show-target 1  grep 1  val 3  other 1  val-fail 1$/);
  });
});
