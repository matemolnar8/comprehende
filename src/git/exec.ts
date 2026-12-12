import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";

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
    if (value === undefined || GIT_DIR_VARS.has(key.toUpperCase())) {
      continue;
    }
    env[key] = value;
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

export async function git(
  cwd: string,
  args: string[],
  opts?: { allowFail?: boolean; env?: NodeJS.ProcessEnv },
): Promise<string> {
  try {
    const { stdout } = await execFileAsync("git", ["-c", "core.quotepath=false", ...args], {
      cwd,
      env: { ...gitEnv(), ...opts?.env, GIT_TERMINAL_PROMPT: "0" },
      encoding: "utf8",
      maxBuffer: MAX_BUFFER,
    });
    return stdout;
  } catch (error) {
    const failure = asExecFailure(error);
    if (opts?.allowFail) {
      return failure.stdout;
    }
    throw gitFailure(args, failure);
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
    throw gitFailure(args, asExecFailure(error));
  }
}

export function gitBufferWithInput(cwd: string, args: string[], input: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const child = spawn("git", ["-c", "core.quotepath=false", ...args], {
      cwd,
      env: gitEnv(),
      stdio: ["pipe", "pipe", "pipe"],
    });
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    let settled = false;

    const fail = (error: unknown) => {
      if (settled) {
        return;
      }
      settled = true;
      reject(error);
    };

    child.stdout.on("data", (chunk: Buffer) => {
      stdout.push(chunk);
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr.push(chunk);
    });
    // Git can exit before reading all of stdin (for example, outside a repo); ignore EPIPE.
    child.stdin.on("error", () => {});
    child.on("error", (error) => {
      fail(
        gitFailure(args, {
          message: error.message,
          stdout: "",
          stderr: Buffer.concat(stderr).toString("utf8"),
          code: null,
        }),
      );
    });
    child.on("close", (code, signal) => {
      if (code !== 0) {
        fail(
          gitFailure(args, {
            message: signal ? `killed by ${signal}` : `exit code ${code}`,
            stdout: "",
            stderr: Buffer.concat(stderr).toString("utf8"),
            code,
          }),
        );
        return;
      }
      if (settled) {
        return;
      }
      settled = true;
      resolve(Buffer.concat(stdout));
    });

    child.stdin.end(input);
  });
}

export async function gitOk(cwd: string, args: string[]): Promise<boolean> {
  try {
    await git(cwd, args);
    return true;
  } catch {
    return false;
  }
}

type ExecFailure = {
  message: string;
  stdout: string;
  stderr: string;
  code: number | null;
};

function asExecFailure(error: unknown): ExecFailure {
  if (isRecord(error)) {
    return {
      message: typeof error.message === "string" ? error.message : "git failed",
      stdout: bufferText(error.stdout),
      stderr: bufferText(error.stderr),
      code: typeof error.code === "number" ? error.code : null,
    };
  }
  return { message: "git failed", stdout: "", stderr: "", code: null };
}

function bufferText(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }
  if (value instanceof Buffer) {
    return value.toString("utf8");
  }
  return "";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function gitFailure(args: string[], failure: ExecFailure): GitError {
  return new GitError(
    `git ${args.join(" ")} failed: ${failure.stderr.trim() || failure.message}`,
    args,
    failure.stderr,
    failure.code,
  );
}
