import assert from "node:assert/strict";
import { describe, it } from "vite-plus/test";
import { formatTrialCounts, runExitCode, trialLost } from "./result.ts";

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
