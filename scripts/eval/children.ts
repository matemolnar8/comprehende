import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";

const live = new Set<ChildProcessWithoutNullStreams>();
let stopping = false;

export function isStopping(): boolean {
  return stopping;
}

/** `spawn` with piped stdio that tracks the child until it exits, so a stop signal can end it. */
export function spawnChild(
  command: string,
  args: readonly string[],
  opts: { cwd: string; env?: NodeJS.ProcessEnv },
): ChildProcessWithoutNullStreams {
  const child = spawn(command, args, { ...opts, stdio: "pipe" });
  live.add(child);
  const forget = (): void => {
    live.delete(child);
  };
  child.once("exit", forget);
  child.once("error", forget);
  return child;
}

export function liveChildren(): number {
  return live.size;
}

/** Sends SIGTERM to every live child, then SIGKILL to those still alive after `graceMs`. */
export async function killChildren(graceMs = 5000): Promise<void> {
  const children = [...live];
  const exited = children.map(
    (child) =>
      new Promise<void>((resolve) => {
        if (child.exitCode !== null || child.signalCode !== null) {
          resolve();
          return;
        }
        child.once("exit", () => {
          resolve();
        });
      }),
  );
  for (const child of children) {
    child.kill("SIGTERM");
  }
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, graceMs);
  });
  await Promise.race([Promise.all(exited), timeout]);
  clearTimeout(timer);
  for (const child of live) {
    child.kill("SIGKILL");
  }
}

/**
 * On SIGINT or SIGTERM, end every agent the run started and exit. Node's default exit on
 * SIGTERM leaves the children running, still spending quota.
 */
export function exitOnStopSignals(): void {
  const onSignal = (signal: "SIGINT" | "SIGTERM"): void => {
    if (stopping) {
      return;
    }
    stopping = true;
    console.error(`${signal}: stopping ${live.size} agent processes`);
    void killChildren().finally(() => {
      process.exit(signal === "SIGINT" ? 130 : 143);
    });
  };
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => {
      onSignal(signal);
    });
  }
}
