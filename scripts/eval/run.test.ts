import assert from "node:assert/strict";
import { describe, it } from "vite-plus/test";
import { mapPool } from "./run.ts";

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
