import assert from "node:assert/strict";
import { describe, it } from "vite-plus/test";
import { parseClaudeStreamJson } from "./claudecode.ts";

const lines = [
  { type: "system", subtype: "init" },
  {
    type: "assistant",
    message: {
      id: "m1",
      content: [
        { type: "thinking", thinking: "" },
        { type: "tool_use", name: "Bash", input: { command: "node dist/cli/main.js digest" } },
      ],
    },
  },
  {
    type: "assistant",
    message: {
      id: "m1",
      content: [{ type: "tool_use", name: "Read", input: { file_path: "a.ts" } }],
    },
  },
  { type: "user", message: { content: [] } },
  "not json",
  {
    type: "result",
    subtype: "success",
    is_error: false,
    result: "done",
    session_id: "s1",
    total_cost_usd: 0.03,
    usage: {
      input_tokens: 14,
      cache_creation_input_tokens: 100,
      cache_read_input_tokens: 400,
      output_tokens: 50,
      output_tokens_details: { thinking_tokens: 30 },
    },
  },
].map((line) => (typeof line === "string" ? line : JSON.stringify(line)));

describe("claude stream-json", () => {
  it("counts one step per assistant message and lowercases tool names", () => {
    const parsed = parseClaudeStreamJson(lines.join("\n"));
    assert.equal(parsed.steps, 1);
    assert.deepEqual(parsed.toolCalls, [
      { name: "bash", detail: "node dist/cli/main.js digest" },
      { name: "read", detail: "a.ts" },
    ]);
    assert.equal(parsed.result?.usage?.output_tokens_details?.thinking_tokens, 30);
    assert.equal(parsed.result?.total_cost_usd, 0.03);
  });

  it("has no result when the run never finished", () => {
    assert.equal(parseClaudeStreamJson(lines.slice(0, 3).join("\n")).result, undefined);
  });

  it("classifies long Step-5 commands before clipping and captures failed validate tool_results", () => {
    const step5 = [
      `cat > /tmp/out/review.json <<'EOF'`,
      JSON.stringify({ padding: "x".repeat(500), note: "mentions pregroup and git grep" }),
      "EOF",
      "node /tmp/cli/dist/cli/main.js validate --data /tmp/out/review.json",
    ].join("\n");
    const stream = [
      {
        type: "assistant",
        message: {
          id: "m1",
          content: [
            {
              type: "tool_use",
              id: "u1",
              name: "Bash",
              input: {
                command: "node /tmp/cli/dist/cli/main.js pregroup --data /tmp/r.json --digest",
              },
            },
            {
              type: "tool_use",
              id: "u2",
              name: "Bash",
              input: { command: "node /tmp/cli/dist/cli/main.js show --base a --head b --batch 1" },
            },
            {
              type: "tool_use",
              id: "u3",
              name: "Bash",
              input: {
                command: "node /tmp/cli/dist/cli/main.js show --base a --head b --hunk a.ts@1+1",
              },
            },
            {
              type: "tool_use",
              id: "u4",
              name: "Bash",
              input: { command: "git grep -n helper HEAD" },
            },
          ],
        },
      },
      {
        type: "assistant",
        message: {
          id: "m2",
          content: [{ type: "tool_use", id: "u5", name: "Bash", input: { command: step5 } }],
        },
      },
      {
        type: "user",
        message: {
          content: [
            {
              type: "tool_result",
              tool_use_id: "u5",
              is_error: true,
              content: "Exit code 1\nUnassigned hunks: src/a.ts@1+1",
            },
          ],
        },
      },
      {
        type: "assistant",
        message: {
          id: "m3",
          content: [
            {
              type: "tool_use",
              id: "u6",
              name: "Bash",
              input: {
                command: "node /tmp/cli/dist/cli/main.js validate --data /tmp/out/review.json",
              },
            },
          ],
        },
      },
      {
        type: "user",
        message: {
          content: [
            {
              type: "tool_result",
              tool_use_id: "u6",
              is_error: false,
              content: [{ type: "text", text: "ok  2 groups  4 hunk refs  /tmp/out/review.json" }],
            },
          ],
        },
      },
      { type: "result", subtype: "success", is_error: false, result: "done", session_id: "s2" },
    ]
      .map((item) => JSON.stringify(item))
      .join("\n");

    const parsed = parseClaudeStreamJson(stream);
    assert.deepEqual(parsed.commands, {
      pregroup: 1,
      showBatch: 1,
      showTarget: 1,
      grep: 1,
      validate: 2,
      other: 0,
    });
    assert.equal(parsed.toolCalls[4]?.detail?.length, 200);
    assert.deepEqual(parsed.validateErrors, ["Exit code 1\nUnassigned hunks: src/a.ts@1+1"]);
  });

  it("extracts array-block validate errors and omits errors when validate passes", () => {
    const stream = [
      {
        type: "assistant",
        message: {
          id: "m1",
          content: [
            {
              type: "tool_use",
              id: "u1",
              name: "Bash",
              input: { command: "npx comprehende@0.16.0 validate --data r.json" },
            },
          ],
        },
      },
      {
        type: "user",
        message: {
          content: [
            {
              type: "tool_result",
              tool_use_id: "u1",
              is_error: true,
              content: [{ type: "text", text: "Missing fileNotes for src/b.ts" }],
            },
          ],
        },
      },
    ]
      .map((item) => JSON.stringify(item))
      .join("\n");
    assert.deepEqual(parseClaudeStreamJson(stream).validateErrors, [
      "Missing fileNotes for src/b.ts",
    ]);
    assert.deepEqual(parseClaudeStreamJson(lines.join("\n")).validateErrors, []);
  });
});
