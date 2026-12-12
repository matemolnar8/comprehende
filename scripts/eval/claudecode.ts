import * as z from "zod";
import { TASK_TIMEOUT_MS } from "./constants.ts";
import { clipToolDetail, rawToolDetail, runHeadless } from "./headless.ts";
import { errorLine } from "./infra.ts";
import type { AgentRunResult, ToolCallRecord } from "./musecode.ts";
import {
  emptyCommandCounts,
  isShellTool,
  pushValidateError,
  recordShellCommand,
  type CommandCounts,
} from "./telemetry.ts";

export const CLAUDE_EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;
export type ClaudeEffort = (typeof CLAUDE_EFFORTS)[number];

const count = z.number().int().nonnegative().catch(0).default(0);

const assistantEvent = z.object({
  type: z.literal("assistant"),
  message: z.object({
    id: z.string(),
    content: z.array(
      z.looseObject({
        type: z.string(),
        id: z.string().optional(),
        name: z.string().optional(),
        input: z.record(z.string(), z.unknown()).optional(),
      }),
    ),
  }),
});

const toolResultContent = z.union([
  z.string(),
  z.array(z.looseObject({ type: z.string(), text: z.string().optional() })),
]);

const userEvent = z.object({
  type: z.literal("user"),
  message: z.object({
    content: z.union([
      z.string(),
      z.array(
        z.looseObject({
          type: z.string(),
          tool_use_id: z.string().optional(),
          is_error: z.boolean().optional(),
          content: toolResultContent.optional(),
        }),
      ),
    ]),
  }),
});

const resultEvent = z.object({
  type: z.literal("result"),
  subtype: z.string(),
  is_error: z.boolean(),
  result: z.string().optional(),
  session_id: z.string().optional(),
  total_cost_usd: z.number().optional(),
  usage: z
    .object({
      input_tokens: count,
      cache_creation_input_tokens: count,
      cache_read_input_tokens: count,
      output_tokens: count,
      output_tokens_details: z.object({ thinking_tokens: count }).optional(),
    })
    .optional(),
});

const streamEvent = z.union([assistantEvent, userEvent, resultEvent]);

export type ClaudeStreamResult = {
  steps: number;
  toolCalls: ToolCallRecord[];
  commands?: CommandCounts;
  validateErrors: string[];
  result: z.infer<typeof resultEvent> | undefined;
};

function toolResultText(
  content: z.infer<typeof toolResultContent> | undefined,
): string | undefined {
  if (typeof content === "string") {
    return content.trim() === "" ? undefined : content;
  }
  if (Array.isArray(content)) {
    const joined = content
      .map((item) => item.text)
      .filter((text): text is string => typeof text === "string" && text !== "")
      .join("\n");
    return joined === "" ? undefined : joined;
  }
  return undefined;
}

/** Reads `claude -p --output-format stream-json --verbose` stdout. Unknown lines are skipped. */
export function parseClaudeStreamJson(stdout: string): ClaudeStreamResult {
  const toolCalls: ToolCallRecord[] = [];
  const commands = emptyCommandCounts();
  let sawShell = false;
  const validateErrors: string[] = [];
  const validateCallIds = new Set<string>();
  const messageIds = new Set<string>();
  let result: ClaudeStreamResult["result"];
  for (const line of stdout.split("\n")) {
    let json: unknown;
    try {
      json = JSON.parse(line);
    } catch {
      continue;
    }
    const event = streamEvent.safeParse(json);
    if (!event.success) {
      continue;
    }
    if (event.data.type === "result") {
      result = event.data;
      continue;
    }
    if (event.data.type === "user") {
      if (Array.isArray(event.data.message.content)) {
        for (const block of event.data.message.content) {
          if (
            block.type === "tool_result" &&
            block.is_error === true &&
            block.tool_use_id !== undefined &&
            validateCallIds.has(block.tool_use_id)
          ) {
            pushValidateError(validateErrors, toolResultText(block.content));
          }
        }
      }
      continue;
    }
    messageIds.add(event.data.message.id);
    for (const block of event.data.message.content) {
      if (block.type === "tool_use" && block.name !== undefined) {
        const name = block.name.toLowerCase();
        const raw = rawToolDetail(block.input, ["command", "file_path", "pattern"]);
        const detail = clipToolDetail(raw);
        toolCalls.push(detail === undefined ? { name } : { name, detail });
        if (isShellTool(name) && raw !== undefined) {
          sawShell = true;
          const kinds = recordShellCommand(commands, raw);
          if (kinds.includes("validate") && block.id !== undefined) {
            validateCallIds.add(block.id);
          }
        }
      }
    }
  }
  return {
    steps: messageIds.size,
    toolCalls,
    ...(sawShell ? { commands } : {}),
    validateErrors,
    result,
  };
}

/**
 * Headless `claude -p`. Uses only the Claude Code login: API key variables are removed
 * from the child environment. The prompt travels on stdin.
 */
export async function runClaudeCodeAgent(opts: {
  cwd: string;
  model: string;
  effort: ClaudeEffort | undefined;
  prompt: string;
  /** Folders outside cwd the agent reads or writes: the skill, sources, and output. */
  addDirs: readonly string[];
  /** Keep the session on disk so `claude --resume <sessionId>` can debrief it. */
  persistSession: boolean;
  timeoutMs?: number;
}): Promise<AgentRunResult> {
  const timeoutMs = opts.timeoutMs ?? TASK_TIMEOUT_MS;
  const started = Date.now();
  const args = [
    "-p",
    "--output-format",
    "stream-json",
    "--verbose",
    "--model",
    opts.model,
    ...(opts.effort === undefined ? [] : ["--effort", opts.effort]),
    "--dangerously-skip-permissions",
    "--disable-slash-commands",
    "--strict-mcp-config",
    ...(opts.persistSession ? [] : ["--no-session-persistence"]),
    ...opts.addDirs.flatMap((dir) => ["--add-dir", dir]),
  ];
  const { ANTHROPIC_API_KEY: _key, ANTHROPIC_AUTH_TOKEN: _token, ...env } = process.env;
  const { code, stdout, stderr } = await runHeadless("claude", args, {
    cwd: opts.cwd,
    env,
    stdin: opts.prompt,
    timeoutMs,
  });
  if (code === "timeout") {
    throw new Error(`agent timed out after ${timeoutMs}ms`);
  }
  const { steps, toolCalls, commands, validateErrors, result } = parseClaudeStreamJson(stdout);
  const base = {
    text: result?.result ?? "",
    durationMs: Date.now() - started,
    steps,
    toolCalls,
    ...(commands === undefined ? {} : { commands }),
    ...(validateErrors.length > 0 ? { validateErrors } : {}),
    sessionId: result?.session_id,
    costUsd: result?.total_cost_usd,
  };
  if (result === undefined || result.is_error || result.subtype !== "success") {
    return {
      ...base,
      status: "error",
      tokens: 0,
      error:
        result === undefined
          ? errorLine(stderr) || `claude exited ${String(code)} with no result event`
          : // A usage limit ends as subtype success with is_error; its message is the result text.
            `claude run ended ${result.subtype}: ${(result.result ?? "").slice(0, 300)}`,
    };
  }
  const usage = result.usage;
  const inputTokens =
    (usage?.input_tokens ?? 0) +
    (usage?.cache_creation_input_tokens ?? 0) +
    (usage?.cache_read_input_tokens ?? 0);
  const outputTokens = usage?.output_tokens ?? 0;
  return {
    ...base,
    status: "finished",
    tokens: inputTokens + outputTokens,
    inputTokens,
    outputTokens,
    cacheReadTokens: usage?.cache_read_input_tokens ?? 0,
    reasoningTokens: usage?.output_tokens_details?.thinking_tokens,
  };
}
