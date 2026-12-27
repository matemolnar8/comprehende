import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "vite-plus/test";
import { tempRoots } from "../../src/test/temp-roots.ts";
import { mapPool, readProducedBy } from "./run.ts";

const roots = tempRoots();

describe("readProducedBy", () => {
  it("names the producer of the saved reviews, not the default one", async () => {
    const dir = await mkdtemp(join(tmpdir(), "comprehende-rescore-"));
    roots.push(dir);
    assert.deepEqual(await readProducedBy(dir), { skillTree: "unknown", producerModel: "unknown" });

    const producedBy = {
      skillTree: "963f606",
      skill: "other/skill",
      cliVersion: "1.2.3",
      producerModel: "claude-opus-5-5",
      producerEffort: "high",
    };
    const summary = { ...producedBy, stamp: "s", graderModel: "m", graders: true, cases: [] };
    await writeFile(join(dir, "summary.json"), JSON.stringify(summary));
    assert.deepEqual(await readProducedBy(dir), producedBy);

    await writeFile(join(dir, "summary.json"), "{");
    await assert.rejects(() => readProducedBy(dir));
  });
});

describe("mapPool", () => {
  it("starts no new item once stopped and leaves those undefined", async () => {
    let stopped = false;
    const started: number[] = [];
    const out = await mapPool(
      [1, 2, 3, 4, 5],
      2,
      () => stopped,
      async (n) => {
        started.push(n);
        // 2 ends while 3 runs, so 3 has started and 4 has not.
        const delayMs = n === 2 ? 5 : n === 3 ? 50 : 1;
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        if (n === 2) {
          stopped = true;
        }
        return n * 10;
      },
    );
    assert.deepEqual(started, [1, 2, 3]);
    assert.deepEqual(out, [10, 20, 30, undefined, undefined]);
  });
});
