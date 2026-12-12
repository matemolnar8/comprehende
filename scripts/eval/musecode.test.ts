import assert from "node:assert/strict";
import { describe, it } from "vite-plus/test";
import {
  contributorMode,
  contributorModel,
  parseExportUsage,
  parseExportValidateErrors,
  parseMuseAllowance,
  parseMuseExecJsonl,
} from "./musecode.ts";

function line(payload: unknown): string {
  return JSON.stringify({
    schema_version: 1,
    id: "x",
    stream: { kind: "session", id: "s" },
    sequence: 1,
    recorded_at: 1,
    record_type: "event",
    durability: "durable",
    causation_id: "c",
    payload_type: "p",
    payload_schema_version: 1,
    payload,
  });
}

function intent(operation: string): string {
  return line({ kind: "task_lifecycle", event: { kind: "side_effect_intent", operation } });
}

function terminal(terminal: string, text: string, reason: string | null = null): string {
  return line({ kind: "run_terminal", terminal, text, reason });
}

describe("muse exec JSONL", () => {
  it("reads the terminal text, tool calls, and model steps", () => {
    const out = [
      intent("tool:read_file"),
      intent("model.response"),
      intent("model.response"),
      intent("reminder.child_run"),
      terminal("completed", '{"findings":[]}'),
    ].join("\n");
    const parsed = parseMuseExecJsonl(out);
    assert.equal(parsed.terminal, "completed");
    assert.equal(parsed.text, '{"findings":[]}');
    assert.deepEqual(parsed.toolCalls, [{ name: "read_file" }]);
    assert.equal(parsed.steps, 2);
    assert.equal(parsed.reason, undefined);
  });

  it("captures the session id from the stream envelope", () => {
    const out = [
      JSON.stringify({
        schema_version: 1,
        stream: { kind: "session", id: "sess-1" },
        payload_type: "run.lifecycle.started",
        payload: { kind: "run_started" },
      }),
      terminal("completed", "DONE"),
    ].join("\n");
    assert.equal(parseMuseExecJsonl(out).sessionId, "sess-1");
  });

  it("leaves session id undefined when no session stream arrived", () => {
    const raw = JSON.stringify({
      payload_type: "p",
      payload: { kind: "run_terminal", terminal: "completed", text: "DONE", reason: null },
    });
    assert.equal(parseMuseExecJsonl(raw).sessionId, undefined);
  });

  it("keeps a non-completed terminal with its reason", () => {
    const parsed = parseMuseExecJsonl(terminal("failed", "partial", "boom"));
    assert.equal(parsed.terminal, "failed");
    assert.equal(parsed.reason, "boom");
    assert.equal(parsed.text, "partial");
  });

  it("skips blank lines and non-JSON banners", () => {
    const parsed = parseMuseExecJsonl(
      `\nmuse: workspace root: /tmp\n${terminal("completed", "DONE")}\n`,
    );
    assert.equal(parsed.terminal, "completed");
    assert.equal(parsed.text, "DONE");
  });

  it("returns an empty terminal when no terminal event arrived", () => {
    const parsed = parseMuseExecJsonl(intent("tool:read_file"));
    assert.equal(parsed.terminal, "");
    assert.equal(parsed.text, "");
    assert.deepEqual(parsed.toolCalls, [{ name: "read_file" }]);
  });

  it("classifies raw shell commands before clipping and captures failed validate outcomes", () => {
    const step5 = [
      `cat > /tmp/out/review.json <<'EOF'`,
      JSON.stringify({ padding: "x".repeat(500), summary: "pregroup and show --batch" }),
      "EOF",
      "node /tmp/cli/dist/cli/main.js validate --data /tmp/out/review.json",
    ].join("\n");
    const shellIntent = (id: string, command: string): string =>
      JSON.stringify({
        id,
        stream: { kind: "session", id: "s1" },
        payload: {
          kind: "task_lifecycle",
          event: { kind: "side_effect_intent", operation: "tool:shell", input: { command } },
        },
      });
    const out = [
      shellIntent("i1", "node /tmp/cli/dist/cli/main.js pregroup --data r.json --digest"),
      shellIntent("i2", "node /tmp/cli/dist/cli/main.js show --base a --head b --batch 1"),
      shellIntent("i3", "node /tmp/cli/dist/cli/main.js show --base a --head b --file src/a.ts"),
      shellIntent("i4", "git grep -n symbol HEAD"),
      shellIntent("i5", step5),
      JSON.stringify({
        id: "r5",
        causation_id: "i5",
        stream: { kind: "session", id: "s1" },
        payload: {
          kind: "task_lifecycle",
          event: {
            kind: "side_effect_outcome",
            exit_code: 1,
            stderr: "Unassigned hunks: src/a.ts@1+1",
          },
        },
      }),
      shellIntent("i6", "node /tmp/cli/dist/cli/main.js validate --data /tmp/out/review.json"),
      JSON.stringify({
        id: "r6",
        causation_id: "i6",
        stream: { kind: "session", id: "s1" },
        payload: {
          kind: "task_lifecycle",
          event: { kind: "side_effect_outcome", exit_code: 0, stdout: "ok 1 groups" },
        },
      }),
      terminal("completed", "DONE"),
    ].join("\n");

    const parsed = parseMuseExecJsonl(out);
    assert.deepEqual(parsed.commands, {
      pregroup: 1,
      showBatch: 1,
      showTarget: 1,
      grep: 1,
      validate: 2,
      other: 0,
    });
    assert.equal(parsed.toolCalls[4]?.detail?.length, 200);
    assert.deepEqual(parsed.validateErrors, ["Unassigned hunks: src/a.ts@1+1"]);
  });
});

function exportRecord(usage: unknown): unknown {
  return {
    envelope: {
      payload_type: "runtime.session",
      payload: { kind: "run", event: { kind: "model_completed", usage, duration_ms: 9 } },
    },
  };
}

describe("contributor model", () => {
  it("maps a bare muse-spark id to its contributor tier", () => {
    assert.equal(contributorModel("muse-spark-1.3"), "muse-spark-1.3-contributor");
    assert.equal(contributorModel("muse-spark-1.3-contributor"), "muse-spark-1.3-contributor");
    assert.equal(contributorModel("muse-spark-1.3-turbo"), "muse-spark-1.3-turbo");
    assert.equal(contributorModel("muse-wonder-1.0"), "muse-wonder-1.0");
  });

  it("turns contributor mode on for contributor variants and Wonder, off for Ember", () => {
    assert.equal(contributorMode("muse-spark-1.3"), "on");
    assert.equal(contributorMode("muse-spark-1.3-contributor"), "on");
    assert.equal(contributorMode("muse-ember-1.0"), "off");
    assert.equal(contributorMode("contributor-preview-1.0"), "off");
    assert.equal(contributorMode("muse-wonder-1.0"), "on");
  });
});

describe("muse export usage", () => {
  it("sums model_completed usage across completions", () => {
    const usage = parseExportUsage({
      events: [
        exportRecord({
          input_tokens: 100,
          output_tokens: 20,
          cached_tokens: 10,
          reasoning_tokens: 5,
        }),
        exportRecord({ input_tokens: 50, output_tokens: 7, cached_tokens: 0, reasoning_tokens: 0 }),
        { envelope: { payload: { event: { kind: "goal_usage_attribution" } } } },
      ],
    });
    assert.deepEqual(usage, {
      inputTokens: 150,
      outputTokens: 27,
      cachedTokens: 10,
      reasoningTokens: 5,
      completions: 2,
    });
  });

  it("returns zeros for missing or malformed documents", () => {
    const zero = {
      inputTokens: 0,
      outputTokens: 0,
      cachedTokens: 0,
      reasoningTokens: 0,
      completions: 0,
    };
    assert.deepEqual(parseExportUsage(undefined), zero);
    assert.deepEqual(parseExportUsage({}), zero);
    assert.deepEqual(parseExportUsage({ events: "nope" }), zero);
    assert.deepEqual(parseExportUsage({ events: [exportRecord({ input_tokens: "x" })] }), {
      ...zero,
      completions: 1,
    });
  });

  it("extracts failed validate errors from session export events and omits them when absent", () => {
    const doc = {
      events: [
        {
          envelope: {
            id: "e1",
            payload: {
              event: {
                kind: "side_effect_intent",
                operation: "tool:bash",
                input: { command: "npx comprehende@0.16.0 validate --data review.json" },
              },
            },
          },
        },
        {
          envelope: {
            id: "e2",
            causation_id: "e1",
            payload: {
              event: {
                kind: "tool_completed",
                ok: false,
                output: { stderr: "Invalid citation source:s9" },
              },
            },
          },
        },
      ],
    };
    assert.deepEqual(parseExportValidateErrors(doc), ["Invalid citation source:s9"]);
    assert.deepEqual(
      parseExportValidateErrors({ events: [exportRecord({ input_tokens: 10 })] }),
      [],
    );
    assert.deepEqual(parseExportValidateErrors(undefined), []);
  });
});

describe("parseMuseAllowance", () => {
  it("refuses a spent window and prints each window", () => {
    const allowance = parseMuseAllowance(
      JSON.stringify({
        allowance: {
          window: { used_percent: 100, resets_at_ms: 1_765_000_000_000 },
          weekly: { used_percent: 41.6 },
        },
        asOfMs: 1,
        schemaVersion: 1,
      }),
    );
    assert.equal(allowance?.exhausted, true);
    assert.match(allowance?.line ?? "", /window 100% used, resets .*; weekly 42% used$/);
  });

  it("lets a run start with room left or no data yet", () => {
    assert.equal(
      parseMuseAllowance(JSON.stringify({ allowance: { window: { used_percent: 12 } } }))
        ?.exhausted,
      false,
    );
    const none = parseMuseAllowance(
      '{"allowance":null,"hint":"no use in this window yet","reason":"server_sent_no_usage","schemaVersion":1}',
    );
    assert.deepEqual(none, {
      exhausted: false,
      line: "Muse subscription: no usage data (no use in this window yet)",
    });
  });

  it("gives up on output it does not know", () => {
    assert.equal(parseMuseAllowance("not json"), undefined);
    assert.equal(parseMuseAllowance(JSON.stringify({ allowance: { tier: "pro" } })), undefined);
  });
});
