import assert from "node:assert/strict";
import { describe, it } from "vite-plus/test";
import { clipToolDetail, rawToolDetail, runHeadless, toolDetail } from "./headless.ts";

describe("runHeadless", () => {
  it("returns the exit when the child exits before it reads stdin", async () => {
    const result = await runHeadless("true", [], {
      cwd: process.cwd(),
      env: process.env,
      stdin: "x".repeat(10_000_000),
      timeoutMs: 10_000,
    });
    assert.equal(result.code, 0);
  });
});

describe("toolDetail", () => {
  it("returns the unclipped command via rawToolDetail and clips via clipToolDetail", () => {
    const command = `${"a".repeat(300)}\nvalidate --data review.json`;
    assert.equal(rawToolDetail({ command }, ["command"]), command);
    const clipped = clipToolDetail(command);
    assert.equal(clipped?.length, 200);
    assert.ok(clipped?.endsWith("..."));
    assert.equal(toolDetail({ command }, ["command"]), clipped);
  });
});
