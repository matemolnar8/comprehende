import assert from "node:assert/strict";
import { describe, it } from "vite-plus/test";
import { classifyInfraError, errorLine, formatInfraStop } from "./infra.ts";

describe("classifyInfraError", () => {
  it("reads quota failures of each provider", () => {
    for (const [provider, error] of [
      ["muse", "API error 429: Subscription quota exhausted. Resets at 14:00 UTC"],
      ["claude", "claude run ended success: 5-hour limit reached ∙ resets 3pm"],
      ["claude", "claude run ended success: Claude AI usage limit reached|1764000000"],
      ["cursor", "cursor-agent run ended error: You've hit your limit for this period"],
    ] as const) {
      assert.equal(classifyInfraError(provider, error)?.kind, "quota", error);
    }
  });

  it("reads login failures", () => {
    for (const error of [
      "Authentication required. Run cursor-agent login.",
      "Invalid API key · Please run /login",
      "OAuth token has expired",
      "API error 401: unauthorized",
    ]) {
      assert.equal(classifyInfraError("cursor", error)?.kind, "auth", error);
    }
  });

  it("leaves other failures to the case", () => {
    for (const error of [
      "agent timed out after 2700000ms",
      "producer did not write /tmp/out/review.json",
      "muse exec exited 1",
      "API error 429: rate limit exceeded, retry after 2s",
      "Context limit reached",
    ]) {
      assert.equal(classifyInfraError("muse", error), undefined, error);
    }
  });
});

describe("errorLine", () => {
  it("prefers the line that names the quota over the last line", () => {
    const stderr = "starting\nAPI error 429: Subscription quota exhausted\nmuse: session closed\n";
    assert.equal(errorLine(stderr), "API error 429: Subscription quota exhausted");
  });

  it("falls back to the last line the filter keeps", () => {
    const stderr = "boom: bad tool\nmuse: session closed\n";
    assert.equal(
      errorLine(stderr, (line) => !line.startsWith("muse:")),
      "boom: bad tool",
    );
    assert.equal(errorLine(""), undefined);
  });

  it("skips a rate limit the agent retried past", () => {
    const stderr = "muse: API error 429: rate limited, retrying\nboom: bad tool\n";
    assert.equal(
      errorLine(stderr, (line) => !line.startsWith("muse:")),
      "boom: bad tool",
    );
  });
});

describe("formatInfraStop", () => {
  it("names the provider and what to do next", () => {
    const stop = { provider: "muse", kind: "quota", error: "API error 429" } as const;
    const text = formatInfraStop(stop, false, 4);
    assert.match(text, /STOPPED: Muse quota/);
    assert.match(text, /4 trials did not start/);
    assert.match(text, /--use-api-key/);
    assert.doesNotMatch(formatInfraStop(stop, true, 0), /Rerun with --use-api-key/);
  });

  it("tells a Cursor user to log in again", () => {
    const stop = { provider: "cursor", kind: "auth", error: "Authentication required" } as const;
    assert.match(formatInfraStop(stop, false, 2), /cursor-agent login/);
  });
});
