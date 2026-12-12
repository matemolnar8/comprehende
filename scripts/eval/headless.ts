import { spawnChild } from "./children.ts";

export type HeadlessOutput = { code: number | "timeout"; stdout: string; stderr: string };

/** Runs a headless agent CLI to exit or timeout. Without `stdin` the child gets an empty, closed stdin. */
export function runHeadless(
  command: string,
  args: readonly string[],
  opts: { cwd: string; env: NodeJS.ProcessEnv; stdin?: string; timeoutMs: number },
): Promise<HeadlessOutput> {
  return new Promise((resolve) => {
    const child = spawnChild(command, args, { cwd: opts.cwd, env: opts.env });
    let out = "";
    let err = "";
    child.stdout.on("data", (chunk: Buffer) => {
      out += chunk.toString();
    });
    child.stderr.on("data", (chunk: Buffer) => {
      err += chunk.toString();
    });
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      resolve({ code: "timeout", stdout: out, stderr: err });
    }, opts.timeoutMs);
    child.on("error", (error) => {
      clearTimeout(timer);
      resolve({ code: 127, stdout: out, stderr: `${err}\n${error.message}` });
    });
    child.on("close", (exit) => {
      clearTimeout(timer);
      resolve({ code: exit ?? 1, stdout: out, stderr: err });
    });
    // A child that exits before reading stdin makes the write fail with EPIPE; its exit code reports the run.
    child.stdin.on("error", () => {});
    child.stdin.end(opts.stdin ?? "");
  });
}

export const TOOL_DETAIL_MAX = 200;

/** The first non-empty string among `keys` of a tool's input, unclipped. */
export function rawToolDetail(
  input: Record<string, unknown> | undefined,
  keys: readonly string[],
): string | undefined {
  return keys
    .map((key) => input?.[key])
    .find((item): item is string => typeof item === "string" && item !== "");
}

/** Clips a tool detail string to 200 characters for compact display and storage. */
export function clipToolDetail(value: string | undefined): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  return value.length > TOOL_DETAIL_MAX ? `${value.slice(0, TOOL_DETAIL_MAX - 3)}...` : value;
}

/** The first non-empty string among `keys` of a tool's input, clipped to 200 characters. */
export function toolDetail(
  input: Record<string, unknown> | undefined,
  keys: readonly string[],
): string | undefined {
  return clipToolDetail(rawToolDetail(input, keys));
}
