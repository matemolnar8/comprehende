import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, it, vi } from "vite-plus/test";
import { compareLines, compareProblems, runCompare, spread, summarySchema } from "./compare.ts";

type Summary = ReturnType<typeof summarySchema.parse>;

function trial(id: string, n: number, must: number, words: number, lost = false) {
  const base = { id, trial: n, ok: !lost, durationMs: 60_000, tokens: 1000 };
  if (lost) {
    return { ...base, producerError: "API error 429: Subscription quota exhausted" };
  }
  return {
    ...base,
    checks: { words, failures: [] },
    rubric: {
      run: { status: "finished" },
      output: {
        must: Array.from({ length: 4 }, (_, i) => ({ item: `m${i}`, yes: i < must })),
        good: [],
        mustNot: [],
        bullets: [],
      },
    },
  };
}

function summary(overrides: Partial<Summary>, cases: unknown[]): Summary {
  return summarySchema.parse({
    stamp: "s",
    skillTree: "963f6069f91e1b36d3fc5afb6f3beaac6f525d25",
    producerModel: "muse-spark-1.3-contributor",
    graderModel: "muse-ember-1.0",
    graders: true,
    ...overrides,
    cases,
  });
}

const row = (lines: string[], caseId: string, metric: string): string[] =>
  (lines.find((line) => line.startsWith(`${caseId} `) && line.split(/\s+/)[1] === metric) ?? "")
    .split(/\s{2,}/)
    .slice(2);

describe("spread", () => {
  it("gives min, median, and max", () => {
    assert.deepEqual(spread([3, 1, 2]), { min: 1, median: 2, max: 3 });
    assert.deepEqual(spread([4, 1, 2, 3]), { min: 1, median: 2.5, max: 4 });
    assert.equal(spread([]), undefined);
  });
});

describe("compareProblems", () => {
  it("names a different case set, producer, or grader", () => {
    const a = summary({}, [trial("x", 1, 4, 100), trial("y", 1, 4, 100)]);
    const b = summary({ producerModel: "claude-sonnet-5-5", graderModel: "muse-spark-1.3" }, [
      trial("x", 1, 4, 100),
      trial("z", 1, 4, 100),
    ]);
    assert.deepEqual(compareProblems(a, b), [
      "case sets differ: only in A y; only in B z",
      "producer model differs: A muse-spark-1.3-contributor, B claude-sonnet-5-5",
      "grader model differs: A muse-ember-1.0, B muse-spark-1.3",
    ]);
  });

  it("accepts a different skill, which is what a comparison measures", () => {
    const a = summary({}, [trial("x", 1, 4, 100)]);
    const b = summary({ skillTree: "aaaaaaa", skill: "/tmp/old" }, [trial("x", 1, 3, 90)]);
    assert.deepEqual(compareProblems(a, b), []);
  });
});

describe("compareLines", () => {
  it("pools trials per case and sums the k-th scored trial of every case, lost trials left out", () => {
    const a = summary({}, [
      trial("x", 1, 2, 100),
      trial("x", 2, 4, 300),
      trial("x", 3, 3, 200),
      trial("y", 1, 1, 50),
      trial("y", 2, 0, 0, true),
      trial("y", 3, 3, 70),
    ]);
    const b = summary({}, [trial("x", 1, 4, 100), trial("y", 1, 4, 100)]);
    const lines = compareLines(a, b);
    assert.deepEqual(row(lines, "x", "must"), ["2/3/4 of 4", "4/4/4 of 4"]);
    assert.deepEqual(row(lines, "y", "must"), ["1/2/3 of 4", "4/4/4 of 4"]);
    assert.deepEqual(row(lines, "y", "lost"), ["1", "0"]);
    // x's first two scored trials (2, 4) plus y's (1, 3): totals 3 and 7.
    assert.deepEqual(row(lines, "total", "must"), ["3/5/7 of 8", "8/8/8 of 8"]);
    assert.deepEqual(row(lines, "total", "words"), ["150/260/370", "200/200/200"]);
    assert.deepEqual(row(lines, "total", "pass"), ["5/5", "2/2"]);
    assert.deepEqual(row(lines, "total", "lost"), ["1", "0"]);
  });

  it("counts a trial with infraStop after writing review.json as lost, not scored", () => {
    const postReviewQuota = {
      ...trial("x", 2, 1, 50),
      ok: false,
      producerError: "Subscription quota exhausted",
      infraStop: { provider: "muse", kind: "quota", error: "Subscription quota exhausted" },
    };
    const a = summary({}, [trial("x", 1, 4, 100), postReviewQuota]);
    const b = summary({}, [trial("x", 1, 4, 100)]);
    const lines = compareLines(a, b);
    assert.deepEqual(row(lines, "x", "pass"), ["1/1", "1/1"]);
    assert.deepEqual(row(lines, "x", "must"), ["4/4/4 of 4", "4/4/4 of 4"]);
    assert.deepEqual(row(lines, "x", "lost"), ["1", "0"]);
    assert.deepEqual(row(lines, "total", "lost"), ["1", "0"]);
  });

  it("compares steps and command telemetry when present and omits them on legacy summaries", () => {
    const legacyLines = compareLines(
      summary({}, [trial("x", 1, 4, 100)]),
      summary({}, [trial("x", 1, 4, 100)]),
    );
    assert.equal(
      legacyLines.some((line) => /\b(?:steps|show|grep|validate)\b/.test(line)),
      false,
    );

    const withTelemetry = (
      id: string,
      n: number,
      steps: number,
      showBatch: number,
      showTarget: number,
      grep: number,
      validate: number,
      validateErrors?: string[],
    ) => ({
      ...trial(id, n, 4, 100),
      producer: {
        steps,
        commands: { pregroup: 1, showBatch, showTarget, grep, validate, other: 0 },
        ...(validateErrors === undefined ? {} : { validateErrors }),
      },
    });
    const a = summary({}, [
      withTelemetry("x", 1, 7, 2, 1, 2, 2, ["Unassigned hunk"]),
      withTelemetry("x", 2, 5, 2, 0, 1, 1),
    ]);
    const b = summary({}, [
      withTelemetry("x", 1, 4, 1, 0, 1, 1),
      withTelemetry("x", 2, 4, 0, 0, 0, 1),
    ]);
    const lines = compareLines(a, b);
    assert.deepEqual(row(lines, "x", "steps"), ["5/6/7", "4/4/4"]);
    assert.deepEqual(row(lines, "x", "pregroup"), ["1/1/1", "1/1/1"]);
    assert.deepEqual(row(lines, "x", "show"), ["2/2/2", "0/0.5/1"]);
    assert.deepEqual(row(lines, "x", "show-target"), ["0/0.5/1", "0/0/0"]);
    assert.deepEqual(row(lines, "x", "grep"), ["1/1.5/2", "0/0.5/1"]);
    assert.deepEqual(row(lines, "x", "validate"), ["1/1.5/2", "1/1/1"]);
    assert.deepEqual(row(lines, "x", "val-fail"), ["0/0.5/1", "0/0/0"]);
    assert.deepEqual(row(lines, "total", "val-fail"), ["0/0.5/1", "0/0/0"]);
    assert.deepEqual(row(lines, "total", "validate"), ["1/1.5/2", "1/1/1"]);
  });
});

describe("runCompare", () => {
  const dirs: string[] = [];
  afterAll(async () => {
    await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
  });

  async function runDir(value: Summary): Promise<string> {
    const dir = await mkdtemp(join(tmpdir(), "comprehende-compare-"));
    dirs.push(dir);
    await writeFile(join(dir, "summary.json"), JSON.stringify(value));
    return dir;
  }

  it("refuses runs with different producers unless --force", async () => {
    const a = await runDir(summary({}, [trial("x", 1, 4, 100)]));
    const b = await runDir(summary({ producerModel: "cursor/gpt-5.5" }, [trial("x", 1, 3, 90)]));
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      assert.equal(await runCompare([a, b]), 1);
      assert.match(String(error.mock.calls[0]?.[0]), /REFUSED: producer model differs/);
      assert.equal(await runCompare([a, b, "--force"]), 0);
      assert.ok(log.mock.calls.some(([line]) => String(line).startsWith("total")));
    } finally {
      log.mockRestore();
      error.mockRestore();
    }
  });
});
