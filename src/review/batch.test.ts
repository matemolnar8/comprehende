import assert from "node:assert/strict";
import { describe, it } from "vite-plus/test";
import { parseUnifiedDiff } from "../git/diff.ts";
import {
  BATCH_CHARS,
  formatBatch,
  buildPregroupDigest,
  formatReadLine,
  readingPlan,
} from "./batch.ts";

/** One modified file whose hunks each add `lines` lines of `width` characters. */
function edited(path: string, hunks: number, lines = 1, width = 10): string {
  const body = Array.from({ length: hunks }, (_, h) => {
    const start = h * 100 + 1;
    const added = Array.from(
      { length: lines },
      (_, i) => `+${`${path}:${h}:${i} `.padEnd(width, "x")}`,
    );
    return [`@@ -${start},1 +${start},${lines + 1} @@`, " keep", ...added].join("\n");
  });
  return [`diff --git a/${path} b/${path}`, `--- a/${path}`, `+++ b/${path}`, ...body].join("\n");
}

function diff(...files: string[]): string {
  return `${files.join("\n")}\n`;
}

const sameChange = (path: string): string =>
  [
    `diff --git a/${path} b/${path}`,
    `--- a/${path}`,
    `+++ b/${path}`,
    "@@ -1 +1 @@",
    "-old()",
    "+next()",
  ].join("\n");

describe("readingPlan", () => {
  it("reads code and skips what reading cannot change, in digest order", () => {
    const plan = readingPlan(
      parseUnifiedDiff(
        diff(
          "diff --git a/old.ts b/kept.ts\nsimilarity index 100%\nrename from old.ts\nrename to kept.ts",
          edited("src/a.ts", 1),
          sameChange("src/b.ts"),
          sameChange("src/c.ts"),
          edited("dist/app.js", 1),
          edited("package-lock.json", 1),
          "diff --git a/blob.bin b/blob.bin\nBinary files a/blob.bin and b/blob.bin differ",
        ),
      ),
    );
    assert.deepEqual(
      plan.read.map((item) => item.file.path),
      ["src/a.ts", "src/b.ts"],
    );
    assert.deepEqual(
      plan.skipped.map((item) => item.path),
      ["kept.ts", "src/c.ts", "dist/app.js", "package-lock.json", "blob.bin"],
    );
    assert.equal(plan.changedLines, 3);
    assert.equal(plan.size.size, "trivial");
    assert.equal(
      formatReadLine(plan),
      "read: show --batch 1 · 3 changed lines in 2 files · 5 files skipped",
    );
    const text = formatBatch(plan, 1);
    assert.match(text, /^# Batch 1 of 1 · 2 files · 3 changed lines\n# Skipped 5 files/);
    assert.match(text, /^# {3}src\/c\.ts · same change as src\/b\.ts$/m);
    assert.match(text, /^# {3}kept\.ts · rename \+0\/-0$/m);
    assert.match(text, /# Last batch$/);
  });

  it("skips pure copies as copy +0/-0 and keeps edited renames and copies in read batches", () => {
    const pureCopy =
      "diff --git a/src/base.ts b/src/base.copy.ts\nsimilarity index 100%\ncopy from src/base.ts\ncopy to src/base.copy.ts";
    const editedRename = [
      "diff --git a/src/old.ts b/src/renamed.ts",
      "similarity index 75%",
      "rename from src/old.ts",
      "rename to src/renamed.ts",
      "--- a/src/old.ts",
      "+++ b/src/renamed.ts",
      "@@ -1,2 +1,2 @@",
      "-export const a = 1;",
      "+export const a = 2;",
      " export const b = 3;",
    ].join("\n");
    const editedCopy = [
      "diff --git a/src/base.ts b/src/fork.ts",
      "similarity index 80%",
      "copy from src/base.ts",
      "copy to src/fork.ts",
      "--- a/src/base.ts",
      "+++ b/src/fork.ts",
      "@@ -1,2 +1,2 @@",
      "-export const x = 1;",
      "+export const x = 2;",
      " export const y = 3;",
    ].join("\n");
    const parsed = parseUnifiedDiff(
      diff(pureCopy, editedRename, editedCopy, edited("schema/a.json", 1)),
    );
    const schema = parsed.find((file) => file.path === "schema/a.json");
    assert.ok(schema);
    schema.generated = true;

    const plan = readingPlan(parsed);
    assert.deepEqual(
      plan.read.map((item) => item.file.path),
      ["src/renamed.ts", "src/fork.ts"],
    );
    assert.deepEqual(
      plan.skipped.map((item) => ({ path: item.path, kind: item.reason.kind })),
      [
        { path: "src/base.copy.ts", kind: "copy" },
        { path: "schema/a.json", kind: "generated" },
      ],
    );
    const batch = formatBatch(plan, 1);
    assert.match(batch, /^# {3}src\/base\.copy\.ts · copy \+0\/-0$/m);
    assert.match(batch, /^# {3}schema\/a\.json · generated$/m);
  });

  it("keeps a file whole when it fits, splits a bigger one at hunks, and splits an oversized hunk at lines", () => {
    const budget = 2_000;
    const plan = readingPlan(
      parseUnifiedDiff(
        diff(
          edited("small.ts", 1, 5),
          edited("medium.ts", 2, 20),
          edited("big.ts", 6, 15, 30),
          edited("huge.ts", 1, 80, 40),
        ),
      ),
      budget,
    );
    const batches = plan.batches.map((_, i) => formatBatch(plan, i + 1));
    assert.ok(batches.length > 3);
    const holding = (path: string): number[] =>
      batches.flatMap((text, i) => (text.includes(`diff --git a/${path} `) ? [i + 1] : []));
    assert.equal(holding("medium.ts").length, 1, "a file that fits the budget is not split");
    assert.ok(holding("big.ts").length > 1, "a file over the budget splits");
    const parts = batches.join("\n").match(/^# big\.ts · hunks \d+-\d+ of 6$/gm) ?? [];
    assert.equal(parts.length, holding("big.ts").length);
    const hugeBatches = holding("huge.ts");
    assert.ok(hugeBatches.length >= 2, "an oversized single hunk splits across batches");
    const hugeHeaders =
      batches.join("\n").match(/^# huge\.ts · hunk 1 of 1 \(part \d+\/\d+\)$/gm) ?? [];
    assert.equal(hugeHeaders.length, hugeBatches.length);
    for (const [i, text] of batches.entries()) {
      assert.ok(text.length <= budget, `batch ${i + 1} is ${text.length} characters`);
    }
    assert.match(batches[0] ?? "", /# Next: show --batch 2$/);
    assert.throws(
      () => formatBatch(plan, batches.length + 1),
      new RegExp(`has ${batches.length} batches \\(show --batch 1\\.\\.${batches.length}\\)`),
    );
  });

  it("splits a 45 KB single-hunk added file into two batches within budget with continuous line numbers", () => {
    const lineCount = 600;
    const body = Array.from({ length: lineCount }, (_, i) => {
      const n = i + 1;
      return `+export const item_${String(n).padStart(3, "0")} = "${"x".repeat(48)}";`;
    });
    const addedFile = [
      "diff --git a/src/large.ts b/src/large.ts",
      "new file mode 100644",
      "--- /dev/null",
      "+++ b/src/large.ts",
      `@@ -0,0 +1,${lineCount} @@`,
      ...body,
    ].join("\n");
    assert.ok(addedFile.length > 44_000 && addedFile.length < 48_000);

    const plan = readingPlan(parseUnifiedDiff(diff(addedFile)), BATCH_CHARS);
    assert.equal(plan.batches.length, 2);

    const batch1 = formatBatch(plan, 1);
    const batch2 = formatBatch(plan, 2);
    assert.ok(batch1.length <= BATCH_CHARS, `batch 1 is ${batch1.length} chars`);
    assert.ok(batch2.length <= BATCH_CHARS, `batch 2 is ${batch2.length} chars`);
    assert.match(batch1, /^# src\/large\.ts · hunk 1 of 1 \(part 1\/2\)$/m);
    assert.match(batch2, /^# src\/large\.ts · hunk 1 of 1 \(part 2\/2\)$/m);
    assert.match(batch1, /^@@ -0,0 \+1,600 @@$/m);
    assert.match(batch2, /^@@ -0,0 \+1,600 @@$/m);

    const extractAdded = (text: string): { lineNo: number; body: string }[] =>
      text.split("\n").flatMap((line) => {
        const match = /^ *(\d+) (\+export const item_\d+ = "x+";)$/.exec(line);
        return match === null ? [] : [{ lineNo: Number(match[1]), body: match[2] ?? "" }];
      });
    const part1Lines = extractAdded(batch1);
    const part2Lines = extractAdded(batch2);
    assert.ok(part1Lines.length > 0 && part2Lines.length > 0);
    const allLines = [...part1Lines, ...part2Lines];
    assert.equal(allLines.length, lineCount);
    assert.deepEqual(
      allLines.map((item) => item.lineNo),
      Array.from({ length: lineCount }, (_, i) => i + 1),
    );
    assert.deepEqual(
      allLines.map((item) => item.body),
      body,
    );
  });

  it("inlines batch 1 in buildPregroupDigest only when it fits within budget", () => {
    const smallPlan = readingPlan(parseUnifiedDiff(diff(edited("src/a.ts", 1, 3))));
    const inlined = buildPregroupDigest(smallPlan, "base...head");
    assert.equal(inlined.inline, true);
    assert.match(inlined.text, /^read: inline · 3 changed lines in 1 file · 0 files skipped$/m);
    assert.match(inlined.text, /^# Batch 1 of 1 · 1 file · 3 changed lines$/m);
    assert.match(inlined.text, /# Last batch$/);

    // Same single-batch plan, but tight budget prevents combining digest + batch 1.
    const notInlined = buildPregroupDigest(smallPlan, "base...head", { budget: 150 });
    assert.equal(notInlined.inline, false);
    assert.match(
      notInlined.text,
      /^read: show --batch 1 · 3 changed lines in 1 file · 0 files skipped$/m,
    );
    assert.doesNotMatch(notInlined.text, /^# Batch 1 of 1/m);

    // Multi-batch plan never inlines, and puts `# Batch files` ahead of `# Facts`.
    const multiPlan = readingPlan(
      parseUnifiedDiff(diff(edited("src/a.ts", 2, 20, 40), edited("src/b.ts", 2, 20, 40))),
      2_000,
    );
    assert.ok(multiPlan.batches.length > 1);
    const multi = buildPregroupDigest(multiPlan, "base...head", {
      budget: 2_000,
      batchFiles: ["/tmp/review.batches/batch-1.diff"],
      facts: ["removed export foo (src/a.ts): 0 refs at head"],
    });
    assert.equal(multi.inline, false);
    assert.match(
      multi.text,
      new RegExp(`^read: show --batch 1\\.\\.${multiPlan.batches.length} ·`, "m"),
    );
    assert.doesNotMatch(multi.text, /^# Batch 1 of /m);
    assert.ok(
      multi.text.indexOf("# Batch files") < multi.text.indexOf("# Facts"),
      "expected # Batch files ahead of # Facts",
    );
  });

  it("gives batch 1 a count per reason when many files are skipped", () => {
    const renames = Array.from(
      { length: 25 },
      (_, i) =>
        `diff --git a/old/${i}.ts b/new/${i}.ts\nsimilarity index 100%\nrename from old/${i}.ts\nrename to new/${i}.ts`,
    );
    const plan = readingPlan(parseUnifiedDiff(diff(...renames, edited("dist/a.js", 1))));
    assert.equal(plan.read.length, 0);
    assert.equal(
      formatBatch(plan, 1),
      [
        "# Batch 1 of 1 · 0 files · 0 changed lines",
        "# Skipped 26 files; show --file <path> reads one. The digest names them: 25 rename +0/-0, 1 generated",
        "# Last batch",
      ].join("\n"),
    );
  });
});
