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

const count = z.number().int().nonnegative().catch(0).default(0);

const initEvent = z.object({
  type: z.literal("system"),
  subtype: z.literal("init"),
  session_id: z.string(),
});

const toolCallEvent = z.object({
  type: z.literal("tool_call"),
  subtype: z.enum(["started", "completed"]),
  call_id: z.string(),
  model_call_id: z.string().optional(),
  /** One key per tool kind (`shellToolCall`, `readToolCall`, ...) or `function`, next to plain fields. */
  tool_call: z.record(z.string(), z.unknown()),
});

const toolCallBody = z.looseObject({
  args: z.record(z.string(), z.unknown()).optional(),
  name: z.string().optional(),
  result: z.unknown().optional(),
});

/** `usage` is not in Cursor's output-format docs; the 2026.10 CLI writes it when the server reports tokens. */
const resultEvent = z.object({
  type: z.literal("result"),
  subtype: z.string(),
  is_error: z.boolean(),
  result: z.string().optional(),
  session_id: z.string().optional(),
  usage: z
    .object({
      inputTokens: count,
      outputTokens: count,
      cacheReadTokens: count,
      cacheWriteTokens: count,
    })
    .optional(),
});

const streamEvent = z.union([initEvent, toolCallEvent, resultEvent]);

export type CursorStreamResult = {
  steps: number;
  toolCalls: ToolCallRecord[];
  commands?: CommandCounts;
  validateErrors: string[];
  sessionId: string | undefined;
  result: z.infer<typeof resultEvent> | undefined;
};

/** Reads `cursor-agent -p --output-format stream-json` stdout. Unknown lines are skipped. */
export function parseCursorStreamJson(stdout: string): CursorStreamResult {
  const toolCalls: ToolCallRecord[] = [];
  const commands = emptyCommandCounts();
  let sawShell = false;
  const validateErrors: string[] = [];
  const validateCallIds = new Set<string>();
  const modelCalls = new Set<string>();
  let sessionId: string | undefined;
  let result: CursorStreamResult["result"];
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
    if (event.data.type === "system") {
      sessionId ??= event.data.session_id;
    } else if (event.data.type === "result") {
      result = event.data;
    } else if (event.data.subtype === "started") {
      modelCalls.add(event.data.model_call_id ?? event.data.call_id);
      const parsed = toolCallOf(event.data.tool_call);
      if (parsed !== undefined) {
        toolCalls.push(parsed.call);
        if (isShellTool(parsed.call.name) && parsed.rawDetail !== undefined) {
          sawShell = true;
          const kinds = recordShellCommand(commands, parsed.rawDetail);
          if (kinds.includes("validate")) {
            validateCallIds.add(event.data.call_id);
          }
        }
      }
    } else if (validateCallIds.has(event.data.call_id)) {
      pushValidateError(validateErrors, cursorShellError(event.data.tool_call));
    }
  }
  return {
    // Tool calls of one model call share its id. The final answer is one more model call.
    steps: modelCalls.size + (result === undefined ? 0 : 1),
    toolCalls,
    ...(sawShell ? { commands } : {}),
    validateErrors,
    sessionId: result?.session_id ?? sessionId,
    result,
  };
}

function toolCallOf(
  toolCall: Record<string, unknown>,
): { call: ToolCallRecord; rawDetail: string | undefined } | undefined {
  for (const [key, value] of Object.entries(toolCall)) {
    const body = toolCallBody.safeParse(value);
    if (!body.success) {
      continue;
    }
    const kind = key.endsWith("ToolCall") ? key.slice(0, -"ToolCall".length) : undefined;
    const rawName = key === "function" ? body.data.name : kind;
    if (rawName === undefined || rawName === "") {
      continue;
    }
    const name = rawName.toLowerCase();
    const rawDetail = rawToolDetail(body.data.args, ["command", "globPattern", "pattern", "path"]);
    const detail = clipToolDetail(rawDetail);
    return { call: detail === undefined ? { name } : { name, detail }, rawDetail };
  }
  return undefined;
}

function cursorShellError(toolCall: Record<string, unknown>): string | undefined {
  for (const value of Object.values(toolCall)) {
    const body = toolCallBody.safeParse(value);
    if (!body.success || body.data.result === undefined) {
      continue;
    }
    const error = extractShellResultError(body.data.result);
    if (error !== undefined) {
      return error;
    }
  }
  return undefined;
}

function extractShellResultError(result: unknown): string | undefined {
  if (!isRecord(result)) {
    return undefined;
  }
  const failure = [result.failure, result.rejected, result.error].find(
    (value) => value !== undefined && value !== null && value !== false && value !== "",
  );
  if (failure !== undefined) {
    return formatFailurePayload(failure) ?? "validate failed";
  }
  const success = isRecord(result.success) ? result.success : undefined;
  const exitCode = success?.exitCode;
  if (typeof exitCode === "number" && exitCode !== 0) {
    return formatFailurePayload(success) ?? `exit code ${String(exitCode)}`;
  }
  return undefined;
}

function formatFailurePayload(payload: unknown): string | undefined {
  if (typeof payload === "string") {
    return payload.trim() === "" ? undefined : payload;
  }
  if (!isRecord(payload)) {
    return undefined;
  }
  const parts = [
    ...new Set(
      ["stderr", "stdout", "message", "error"]
        .map((key) => payload[key])
        .filter((value): value is string => typeof value === "string" && value.trim() !== "")
        .map((value) => value.trim()),
    ),
  ];
  return parts.length > 0 ? parts.join("\n") : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Headless `cursor-agent -p`. Uses only the Cursor CLI login: API key variables are removed
 * from the child environment. The prompt is the positional argument.
 */
export async function runCursorAgent(opts: {
  cwd: string;
  /** Passed to `--model` verbatim, bracket params included. */
  model: string;
  prompt: string;
  /** Folders outside cwd the agent reads or writes: the skill, sources, and output. */
  addDirs: readonly string[];
  timeoutMs?: number;
}): Promise<AgentRunResult> {
  const timeoutMs = opts.timeoutMs ?? TASK_TIMEOUT_MS;
  const started = Date.now();
  const args = [
    "-p",
    "--output-format",
    "stream-json",
    "--model",
    opts.model,
    "--force",
    "--trust",
    "--sandbox",
    "disabled",
    "--workspace",
    opts.cwd,
    ...opts.addDirs.flatMap((dir) => ["--add-dir", dir]),
    opts.prompt,
  ];
  const { CURSOR_API_KEY: _key, CURSOR_AUTH_TOKEN: _token, ...env } = process.env;
  const { code, stdout, stderr } = await runHeadless("cursor-agent", args, {
    cwd: opts.cwd,
    env,
    timeoutMs,
  });
  if (code === "timeout") {
    throw new Error(`agent timed out after ${timeoutMs}ms`);
  }
  const { steps, toolCalls, commands, validateErrors, sessionId, result } =
    parseCursorStreamJson(stdout);
  const base = {
    text: result?.result ?? "",
    durationMs: Date.now() - started,
    steps,
    toolCalls,
    ...(commands === undefined ? {} : { commands }),
    ...(validateErrors.length > 0 ? { validateErrors } : {}),
    sessionId,
  };
  if (result === undefined || result.is_error || result.subtype !== "success") {
    return {
      ...base,
      status: "error",
      tokens: 0,
      error:
        result === undefined
          ? errorLine(stderr) || `cursor-agent exited ${String(code)} with no result event`
          : `cursor-agent run ended ${result.subtype}: ${(result.result ?? "").slice(0, 300)}`,
    };
  }
  const usage = result.usage;
  if (usage === undefined) {
    return { ...base, status: "finished", tokens: 0 };
  }
  // Cursor's inputTokens excludes cache reads and writes.
  const inputTokens = usage.inputTokens + usage.cacheReadTokens + usage.cacheWriteTokens;
  return {
    ...base,
    status: "finished",
    tokens: inputTokens + usage.outputTokens,
    inputTokens,
    outputTokens: usage.outputTokens,
    cacheReadTokens: usage.cacheReadTokens,
  };
}
