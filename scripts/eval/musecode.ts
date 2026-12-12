import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnChild } from "./children.ts";
import { TASK_TIMEOUT_MS } from "./constants.ts";
import { clipToolDetail, rawToolDetail } from "./headless.ts";
import { errorLine } from "./infra.ts";
import {
  classifyShellCommand,
  emptyCommandCounts,
  isShellTool,
  pushValidateError,
  recordShellCommand,
  type CommandCounts,
} from "./telemetry.ts";

export type ToolCallRecord = {
  name: string;
  detail?: string;
};

export type AgentRunResult = {
  text: string;
  status: "finished" | "error" | "cancelled";
  durationMs: number;
  tokens: number;
  inputTokens?: number;
  outputTokens?: number;
  cacheReadTokens?: number;
  /** The part of outputTokens spent on hidden reasoning. */
  reasoningTokens?: number;
  steps: number;
  toolCalls: ToolCallRecord[];
  /** Shell command counts classified on full raw commands before detail clipping. */
  commands?: CommandCounts;
  /** Concise outputs from in-session `validate` shell calls that failed. */
  validateErrors?: string[];
  sessionId?: string;
  /** List-price cost the agent reports. Claude Code only. */
  costUsd?: number;
  error?: string;
};

export type MuseExecResult = {
  text: string;
  terminal: string;
  reason?: string;
  toolCalls: ToolCallRecord[];
  commands: CommandCounts;
  validateErrors: string[];
  steps: number;
  sessionId?: string;
};

export type MuseUsage = {
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
  reasoningTokens: number;
  completions: number;
};

const ZERO_USAGE: MuseUsage = {
  inputTokens: 0,
  outputTokens: 0,
  cachedTokens: 0,
  reasoningTokens: 0,
  completions: 0,
};

type MuseEvent = {
  id?: string;
  causation_id?: string;
  stream?: {
    kind?: string;
    id?: string;
  };
  payload_type?: string;
  payload?: {
    kind?: string;
    terminal?: string;
    text?: string;
    reason?: string | null;
    event?: Record<string, unknown>;
  };
};

const MUSE_DETAIL_KEYS = ["command", "path", "globPattern", "pattern"] as const;

const MUSE_TOOL_RESULT_KINDS = new Set([
  "side_effect_outcome",
  "side_effect_result",
  "side_effect_completed",
  "tool_result",
  "tool_completed",
  "tool_execution_completed",
]);

type ValidateTracker = {
  intentIds: Set<string>;
  pending: boolean;
  errors: string[];
};

export function parseMuseExecJsonl(stdout: string): MuseExecResult {
  const toolCalls: ToolCallRecord[] = [];
  const commands = emptyCommandCounts();
  const tracker: ValidateTracker = { intentIds: new Set(), pending: false, errors: [] };
  let steps = 0;
  let terminal = "";
  let text = "";
  let reason: string | undefined;
  let sessionId: string | undefined;
  for (const line of stdout.split("\n")) {
    const trimmed = line.trim();
    if (trimmed === "") {
      continue;
    }
    let event: MuseEvent;
    try {
      event = JSON.parse(trimmed) as MuseEvent;
    } catch {
      continue;
    }
    if (
      sessionId === undefined &&
      event.stream?.kind === "session" &&
      typeof event.stream.id === "string"
    ) {
      sessionId = event.stream.id;
    }
    const payload = event.payload;
    if (payload?.kind === "run_terminal") {
      terminal = payload.terminal ?? "";
      text = payload.text ?? "";
      reason = payload.reason ?? undefined;
      continue;
    }
    const inner = payload?.event;
    if (!isRecord(inner)) {
      continue;
    }
    const kind = typeof inner.kind === "string" ? inner.kind : "";
    if (kind === "side_effect_intent") {
      const operation = typeof inner.operation === "string" ? inner.operation : "";
      if (operation.startsWith("tool:")) {
        const name = operation.slice("tool:".length);
        const raw = rawDetailOf(inner.input ?? inner.args);
        const detail = clipToolDetail(raw);
        toolCalls.push(detail === undefined ? { name } : { name, detail });
        if (isShellTool(name) && raw !== undefined) {
          const kinds = recordShellCommand(commands, raw);
          trackMuseValidateIntent(tracker, event, inner, kinds.includes("validate"));
        } else {
          tracker.pending = false;
        }
      } else if (operation.startsWith("model.")) {
        steps += 1;
      }
    } else if (MUSE_TOOL_RESULT_KINDS.has(kind)) {
      trackMuseValidateOutcome(tracker, event, inner);
    }
  }
  return {
    text,
    terminal,
    reason,
    toolCalls,
    commands,
    validateErrors: tracker.errors,
    steps,
    sessionId,
  };
}

/**
 * Sum per-completion usage from a `muse export --session <id>` document.
 * `muse exec --json` streams progress events only; token counters live in
 * the durable session log as `model_completed` events, which the export
 * carries verbatim. Echo-provider legs report zeros, which sum to zero.
 */
export function parseExportUsage(document: unknown): MuseUsage {
  if (typeof document !== "object" || document === null || !("events" in document)) {
    return { ...ZERO_USAGE };
  }
  const events = (document as { events?: unknown }).events;
  if (!Array.isArray(events)) {
    return { ...ZERO_USAGE };
  }
  const total = { ...ZERO_USAGE };
  for (const record of events) {
    if (typeof record !== "object" || record === null) {
      continue;
    }
    const event = (record as { envelope?: { payload?: { event?: unknown } } }).envelope?.payload
      ?.event;
    if (typeof event !== "object" || event === null) {
      continue;
    }
    const typed = event as { kind?: unknown; usage?: unknown };
    if (
      typed.kind !== "model_completed" ||
      typeof typed.usage !== "object" ||
      typed.usage === null
    ) {
      continue;
    }
    const usage = typed.usage as Record<string, unknown>;
    total.inputTokens += toCount(usage.input_tokens);
    total.outputTokens += toCount(usage.output_tokens);
    total.cachedTokens += toCount(usage.cached_tokens);
    total.reasoningTokens += toCount(usage.reasoning_tokens);
    total.completions += 1;
  }
  return total;
}

/**
 * Best-effort extraction of failed `validate` tool results from a `muse export --session <id>`
 * document. Returns empty when the export carries no matching tool result events.
 */
export function parseExportValidateErrors(document: unknown): string[] {
  if (!isRecord(document) || !Array.isArray(document.events)) {
    return [];
  }
  const tracker: ValidateTracker = { intentIds: new Set(), pending: false, errors: [] };
  for (const record of document.events) {
    if (!isRecord(record) || !isRecord(record.envelope)) {
      continue;
    }
    const envelope = record.envelope as MuseEvent;
    const inner = envelope.payload?.event;
    if (!isRecord(inner)) {
      continue;
    }
    const kind = typeof inner.kind === "string" ? inner.kind : "";
    if (kind === "side_effect_intent") {
      const operation = typeof inner.operation === "string" ? inner.operation : "";
      if (operation.startsWith("tool:")) {
        const name = operation.slice("tool:".length);
        const raw = rawDetailOf(inner.input ?? inner.args);
        const isValidate =
          isShellTool(name) && raw !== undefined
            ? classifyShellCommand(raw).includes("validate")
            : false;
        trackMuseValidateIntent(tracker, envelope, inner, isValidate);
      }
    } else if (MUSE_TOOL_RESULT_KINDS.has(kind)) {
      trackMuseValidateOutcome(tracker, envelope, inner);
    }
  }
  return tracker.errors;
}

function trackMuseValidateIntent(
  tracker: ValidateTracker,
  envelope: MuseEvent,
  inner: Record<string, unknown>,
  isValidate: boolean,
): void {
  tracker.pending = isValidate;
  if (!isValidate) {
    return;
  }
  for (const id of [envelope.id, inner.id, inner.intent_id, inner.call_id, inner.tool_call_id]) {
    if (typeof id === "string" && id !== "") {
      tracker.intentIds.add(id);
    }
  }
}

function trackMuseValidateOutcome(
  tracker: ValidateTracker,
  envelope: MuseEvent,
  inner: Record<string, unknown>,
): void {
  const linkIds = [
    inner.intent_id,
    inner.call_id,
    inner.tool_call_id,
    envelope.causation_id,
  ].filter((id): id is string => typeof id === "string" && id !== "");
  const matched =
    linkIds.length > 0 ? linkIds.some((id) => tracker.intentIds.has(id)) : tracker.pending;
  tracker.pending = false;
  if (!matched) {
    return;
  }
  pushValidateError(tracker.errors, extractMuseToolError(inner));
}

function extractMuseToolError(inner: Record<string, unknown>): string | undefined {
  const nested = isRecord(inner.result)
    ? inner.result
    : isRecord(inner.output)
      ? inner.output
      : undefined;
  const exitCode = inner.exit_code ?? inner.exitCode ?? nested?.exit_code ?? nested?.exitCode;
  const status = typeof inner.status === "string" ? inner.status : undefined;
  const failed =
    inner.is_error === true ||
    inner.ok === false ||
    inner.success === false ||
    status === "error" ||
    status === "failed" ||
    (typeof exitCode === "number" && exitCode !== 0) ||
    (typeof inner.error === "string" && inner.error.trim() !== "");
  if (!failed) {
    return undefined;
  }
  const parts = [
    ...new Set(
      [
        inner.error,
        inner.stderr,
        nested?.stderr,
        nested?.error,
        inner.stdout,
        nested?.stdout,
        typeof inner.output === "string" ? inner.output : undefined,
        typeof inner.result === "string" ? inner.result : undefined,
        typeof inner.content === "string" ? inner.content : undefined,
      ]
        .filter((value): value is string => typeof value === "string" && value.trim() !== "")
        .map((value) => value.trim()),
    ),
  ];
  if (parts.length > 0) {
    return parts.join("\n");
  }
  return typeof exitCode === "number" ? `exit code ${String(exitCode)}` : "validate failed";
}

function toCount(value: unknown): number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

/** Unclipped tool detail (command, path, pattern) for command classification and cli-hunt. */
function rawDetailOf(input: unknown): string | undefined {
  return isRecord(input) ? rawToolDetail(input, MUSE_DETAIL_KEYS) : undefined;
}

/**
 * Flags producer calls that hunt for the CLI instead of running the pinned
 * one from the prompt: reads or searches under dist, or another build/pack.
 * Muse tool names carry suffixes (read_file), so match the base name.
 */
export function isCliHuntCall(call: ToolCallRecord): boolean {
  const detail = call.detail ?? "";
  const base = call.name.replace(/[_-].*$/, "");
  switch (base) {
    case "glob":
      return /dist|cli\/main|package\.json/i.test(detail);
    case "ls":
    case "list":
      return /(?:^|\/)dist(?:\/|$)|(?:^|\/)cli(?:\/|$)/.test(detail);
    case "grep":
    case "search":
      return /(?:^|\/)dist(?:\/|$)|cli\/main/.test(detail);
    case "read":
      return /(?:^|\/)dist\/|cli\/main\.js/.test(detail);
    case "shell":
    case "exec":
    case "bash":
      return (
        /(?:\bls\b|\bfind\b|\bwhich\b|\btype\b|\bglob\b).{0,80}(?:dist|comprehende|cli\/main)/i.test(
          detail,
        ) ||
        /(?:pnpm|npm)\s+(?:run\s+)?build\b/.test(detail) ||
        /npm pack/.test(detail)
      );
    default:
      return false;
  }
}

/** Offline `muse export --session <id>`. Returns zeros and no errors when the export fails. */
async function readMuseExport(
  sessionId: string,
  cwd: string,
): Promise<{ usage: MuseUsage; validateErrors: string[] }> {
  const outPath = join(cwd, "usage-export.json");
  const code = await new Promise<number>((resolve) => {
    let child;
    try {
      child = spawnChild("muse", ["export", "--session", sessionId, "--out", outPath], { cwd });
    } catch {
      resolve(127);
      return;
    }
    child.stdin.end();
    child.stdout.resume();
    child.stderr.resume();
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      resolve(124);
    }, 60_000);
    child.on("error", () => {
      clearTimeout(timer);
      resolve(127);
    });
    child.on("close", (exit) => {
      clearTimeout(timer);
      resolve(exit ?? 1);
    });
  });
  if (code !== 0) {
    return { usage: { ...ZERO_USAGE }, validateErrors: [] };
  }
  try {
    const doc: unknown = JSON.parse(await readFile(outPath, "utf8"));
    return { usage: parseExportUsage(doc), validateErrors: parseExportValidateErrors(doc) };
  } catch {
    return { usage: { ...ZERO_USAGE }, validateErrors: [] };
  }
}

/**
 * The contributor tier of a muse-spark model. A bare `muse-spark-1.3` becomes
 * `muse-spark-1.3-contributor`; other ids pass through unchanged. Whether a
 * run also passes `--contributor-mode on` is contributorMode's call.
 */
export function contributorModel(model: string): string {
  return /^muse-spark-[\d.]+$/.test(model) ? `${model}-contributor` : model;
}

/**
 * Contributor mode runs on the muse-spark contributor variants and on
 * Muse Wonder, which Muse Code offers in either mode. Muse Ember has no
 * contributor variant and rejects it: `muse-ember-1.0` with contributor
 * mode on fails with "does not exist or you lack access", on the
 * subscription too, because subscriptions default to contributor mode.
 * Pass off explicitly for models that reject it.
 */
export function contributorMode(model: string): "on" | "off" {
  const resolved = contributorModel(model);
  return resolved.endsWith("-contributor") || resolved.startsWith("muse-wonder") ? "on" : "off";
}

export type MuseAllowance = { exhausted: boolean; line: string };

/**
 * Reads `muse usage --json`: each allowance window with its percent used. Undefined when the
 * output has a shape this code does not know, so the caller prints it as is.
 */
export function parseMuseAllowance(stdout: string): MuseAllowance | undefined {
  let json: unknown;
  try {
    json = JSON.parse(stdout);
  } catch {
    return undefined;
  }
  if (!isRecord(json) || !("allowance" in json)) {
    return undefined;
  }
  if (json.allowance === null) {
    const hint = typeof json.hint === "string" ? ` (${json.hint})` : "";
    return { exhausted: false, line: `Muse subscription: no usage data${hint}` };
  }
  const windows: { name: string; used: number; resetsAtMs: unknown }[] = [];
  const walk = (value: unknown, name: string): void => {
    if (!isRecord(value)) {
      return;
    }
    const used = value.used_percent ?? value.usedPercent;
    if (typeof used === "number") {
      windows.push({ name, used, resetsAtMs: value.resets_at_ms ?? value.resetsAtMs });
      return;
    }
    for (const [key, child] of Object.entries(value)) {
      walk(child, key);
    }
  };
  walk(json.allowance, "allowance");
  if (windows.length === 0) {
    return undefined;
  }
  const parts = windows.map(({ name, used, resetsAtMs }) => {
    const resets =
      typeof resetsAtMs === "number" ? `, resets ${new Date(resetsAtMs).toLocaleString()}` : "";
    return `${name} ${Math.round(used)}% used${resets}`;
  });
  return {
    exhausted: windows.some((item) => item.used >= 100),
    line: `Muse subscription: ${parts.join("; ")}`,
  };
}

/**
 * `muse usage --json` makes no model call. Refuses only a run whose subscription window is
 * spent; any other answer, failures included, is printed and the run goes on.
 */
export async function checkMuseAllowance(cwd: string): Promise<{ ok: boolean; message: string }> {
  const { code, stdout, stderr } = await spawnMuse(["usage", "--json"], cwd, "", 30_000);
  const allowance = code === 0 ? parseMuseAllowance(stdout) : undefined;
  if (allowance === undefined) {
    const output = `${stdout}\n${stderr}`.trim();
    return { ok: true, message: `muse usage exited ${String(code)}: ${output}` };
  }
  if (allowance.exhausted) {
    return {
      ok: false,
      message: `${allowance.line}\nThe Muse subscription quota is exhausted. Rerun with --use-api-key (pay as you go), or wait for the reset.`,
    };
  }
  return { ok: true, message: allowance.line };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Headless `muse exec`. Prompt travels in a file, the API key in stdin. */
export async function runMuseCodeAgent(opts: {
  cwd: string;
  model: string;
  prompt: string;
  apiKey: string;
  readOnly: boolean;
  timeoutMs?: number;
}): Promise<AgentRunResult> {
  const timeoutMs = opts.timeoutMs ?? TASK_TIMEOUT_MS;
  const started = Date.now();
  const tmp = await mkdtemp(join(tmpdir(), "comprehende-musecode-"));
  try {
    const promptPath = join(tmp, "prompt.txt");
    await writeFile(promptPath, opts.prompt);
    const args = [
      "exec",
      "--json",
      "--trust-workspace",
      "--no-foreign-personal-context",
      "--prompt-file",
      promptPath,
      "--model",
      contributorModel(opts.model),
      "--contributor-mode",
      contributorMode(opts.model),
      ...(opts.readOnly
        ? ["--disable-approval", "--disable-shell", "--disable-write"]
        : ["--yolo"]),
      ...(opts.apiKey === "" ? [] : ["--api-key-stdin"]),
    ];
    const { code, stdout, stderr } = await spawnMuse(args, opts.cwd, opts.apiKey, timeoutMs);
    if (code === "timeout") {
      throw new Error(`agent timed out after ${timeoutMs}ms`);
    }
    const parsed = parseMuseExecJsonl(stdout);
    const commandTelemetry = opts.readOnly ? {} : { commands: parsed.commands };
    const parsedErrors =
      !opts.readOnly && parsed.validateErrors.length > 0
        ? { validateErrors: parsed.validateErrors }
        : {};
    if (code !== 0 && parsed.terminal === "") {
      return {
        text: parsed.text,
        status: "error",
        durationMs: Date.now() - started,
        tokens: 0,
        steps: parsed.steps,
        toolCalls: parsed.toolCalls,
        ...commandTelemetry,
        ...parsedErrors,
        error: museErrorLine(stderr) || `muse exec exited ${String(code)}`,
      };
    }
    if (parsed.terminal !== "" && parsed.terminal !== "completed") {
      return {
        text: parsed.text,
        status: "error",
        durationMs: Date.now() - started,
        tokens: 0,
        steps: parsed.steps,
        toolCalls: parsed.toolCalls,
        ...commandTelemetry,
        ...parsedErrors,
        error: parsed.reason ?? museErrorLine(stderr) ?? `muse run ended ${parsed.terminal}`,
      };
    }
    if (parsed.terminal === "") {
      return {
        text: parsed.text,
        status: "error",
        durationMs: Date.now() - started,
        tokens: 0,
        steps: parsed.steps,
        toolCalls: parsed.toolCalls,
        ...commandTelemetry,
        ...parsedErrors,
        error: museErrorLine(stderr) ?? `muse exec exited ${String(code)} with no terminal event`,
      };
    }
    const exported =
      parsed.sessionId === undefined
        ? { usage: { ...ZERO_USAGE }, validateErrors: [] }
        : await readMuseExport(parsed.sessionId, tmp);
    const validateErrors = opts.readOnly
      ? []
      : parsed.validateErrors.length > 0
        ? parsed.validateErrors
        : exported.validateErrors;
    const inputTokens = exported.usage.inputTokens;
    const outputTokens = exported.usage.outputTokens;
    return {
      text: parsed.text,
      status: "finished",
      durationMs: Date.now() - started,
      tokens: inputTokens + outputTokens,
      inputTokens,
      outputTokens,
      cacheReadTokens: exported.usage.cachedTokens,
      reasoningTokens: exported.usage.reasoningTokens,
      steps: parsed.steps,
      toolCalls: parsed.toolCalls,
      ...commandTelemetry,
      ...(validateErrors.length > 0 ? { validateErrors } : {}),
      sessionId: parsed.sessionId,
    };
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}

async function spawnMuse(
  args: string[],
  cwd: string,
  apiKey: string,
  timeoutMs: number,
): Promise<{ code: number | "timeout"; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    let settled = false;
    const done = (value: { code: number | "timeout"; stdout: string; stderr: string }): void => {
      if (!settled) {
        settled = true;
        resolve(value);
      }
    };
    let child;
    try {
      // META_API_KEY beats the account login, so never inherit it (or the eval
      // key var): the login is the default, and an explicit key travels by stdin.
      const env = { ...process.env };
      delete env.META_API_KEY;
      delete env.MUSE_CODE_API_KEY;
      delete env.MUSE_AUTH_JSON;
      child = spawnChild("muse", args, { cwd, env });
    } catch (error) {
      done({
        code: 127,
        stdout: "",
        stderr: error instanceof Error ? error.message : String(error),
      });
      return;
    }
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on("error", (error) => {
      done({ code: 127, stdout, stderr: `${stderr}\n${error.message}` });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      done({ code: code ?? 1, stdout, stderr });
    });
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      done({ code: "timeout", stdout, stderr });
    }, timeoutMs);
    // A muse that exits before it reads stdin gives EPIPE here; its exit code already reports the failure.
    child.stdin.on("error", () => {});
    if (args.includes("--api-key-stdin")) {
      child.stdin.write(apiKey, () => {
        child.stdin.end();
      });
    } else {
      child.stdin.end();
    }
  });
}

/** Muse prints status notes as `muse: ...` lines; they are the error only when they name a quota or login failure. */
function museErrorLine(stderr: string): string | undefined {
  return errorLine(stderr, (line) => !line.startsWith("muse:"));
}
