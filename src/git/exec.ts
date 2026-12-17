import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { assertSafePath, isSafePath } from "../api/paths.ts";

export { assertSafePath, isSafePath };

const execFileAsync = promisify(execFile);
export const MAX_BUFFER = 64 * 1024 * 1024;

const GIT_DIR_VARS = new Set([
  "GIT_DIR",
  "GIT_WORK_TREE",
  "GIT_INDEX_FILE",
  "GIT_OBJECT_DIRECTORY",
  "GIT_ALTERNATE_OBJECT_DIRECTORIES",
  "GIT_COMMON_DIR",
  "GIT_PREFIX",
]);

/** Drop inherited git dir vars so `cwd` is the repository, and disable interactive auth prompts. */
export function gitEnv(base: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries(base)) {
    if (value !== undefined && !GIT_DIR_VARS.has(key.toUpperCase())) {
      env[key] = value;
    }
  }
  env.GIT_TERMINAL_PROMPT = "0";
  return env;
}

export class GitError extends Error {
  readonly args: string[];
  readonly stderr: string;
  readonly code: number | null;

  constructor(message: string, args: string[], stderr: string, code: number | null) {
    super(message);
    this.name = "GitError";
    this.args = args;
    this.stderr = stderr;
    this.code = code;
  }
}

function toText(value: unknown): string {
  if (typeof value === "string") return value;
  if (value instanceof Buffer) return value.toString("utf8");
  return "";
}

function gitFailure(args: string[], error: unknown): GitError & { stdout: string } {
  const record =
    typeof error === "object" && error !== null ? (error as Record<string, unknown>) : {};
  const stderr = toText(record.stderr);
  const message = typeof record.message === "string" ? record.message : "git failed";
  const code = typeof record.code === "number" ? record.code : null;
  const failure = new GitError(
    `git ${args.slice(0, 3).join(" ")} failed: ${stderr.trim() || message}`,
    args,
    stderr,
    code,
  );
  return Object.assign(failure, { stdout: toText(record.stdout) });
}

export async function git(
  cwd: string,
  args: string[],
  options?: { allowFail?: boolean; env?: NodeJS.ProcessEnv },
): Promise<string> {
  try {
    const { stdout } = await execFileAsync("git", ["-c", "core.quotepath=false", ...args], {
      cwd,
      env: { ...gitEnv(), ...options?.env, GIT_TERMINAL_PROMPT: "0" },
      encoding: "utf8",
      maxBuffer: MAX_BUFFER,
    });
    return stdout;
  } catch (error) {
    const failure = gitFailure(args, error);
    if (options?.allowFail) return failure.stdout;
    throw failure;
  }
}

export async function gitBuffer(cwd: string, args: string[]): Promise<Buffer> {
  try {
    const { stdout } = await execFileAsync("git", ["-c", "core.quotepath=false", ...args], {
      cwd,
      env: gitEnv(),
      encoding: "buffer",
      maxBuffer: MAX_BUFFER,
    });
    return stdout;
  } catch (error) {
    throw gitFailure(args, error);
  }
}

export function gitBufferWithInput(cwd: string, args: string[], input: Buffer): Promise<Buffer> {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn("git", ["-c", "core.quotepath=false", ...args], {
      cwd,
      env: gitEnv(),
      stdio: ["pipe", "pipe", "pipe"],
    });

    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];
    let settled = false;

    const settle = (fn: () => void) => {
      if (settled) return;
      settled = true;
      fn();
    };

    child.stdout.on("data", (chunk: Buffer) => stdoutChunks.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => stderrChunks.push(chunk));
    // Git can exit before reading all of stdin (for example, outside a repo); ignore EPIPE.
    child.stdin.on("error", () => {});

    child.on("error", (error) => {
      settle(() => {
        rejectPromise(
          gitFailure(args, {
            message: error.message,
            stderr: Buffer.concat(stderrChunks).toString("utf8"),
          }),
        );
      });
    });

    child.on("close", (code, signal) => {
      settle(() => {
        if (code === 0) {
          resolvePromise(Buffer.concat(stdoutChunks));
          return;
        }
        rejectPromise(
          gitFailure(args, {
            message: signal ? `killed by ${signal}` : `exit code ${code}`,
            stderr: Buffer.concat(stderrChunks).toString("utf8"),
            code,
          }),
        );
      });
    });

    child.stdin.end(input);
  });
}

export const gitOk = (cwd: string, args: string[]) =>
  git(cwd, args).then(
    () => true,
    () => false,
  );
