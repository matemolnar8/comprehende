import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { describe, it } from "vite-plus/test";
import { killChildren, liveChildren, spawnChild } from "./children.ts";

const childrenModule = new URL("./children.ts", import.meta.url).href;

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

describe("children", () => {
  it("kills a child that ignores SIGTERM after the grace period", async () => {
    const child = spawnChild(
      process.execPath,
      ["-e", "process.on('SIGTERM', () => {}); console.log('ready'); setInterval(() => {}, 1000)"],
      { cwd: process.cwd() },
    );
    await once(child.stdout, "data");
    assert.equal(liveChildren(), 1);
    await killChildren(200);
    await once(child, "exit").catch(() => {});
    assert.equal(child.signalCode, "SIGKILL");
    assert.equal(liveChildren(), 0);
  });

  it("ends its children and exits on SIGTERM", async () => {
    const script = `
      import { exitOnStopSignals, spawnChild } from ${JSON.stringify(childrenModule)};
      exitOnStopSignals();
      const child = spawnChild(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { cwd: process.cwd() });
      console.log(child.pid);
      setInterval(() => {}, 1000);
    `;
    const runner = spawn(process.execPath, ["--input-type=module", "-e", script], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    const [chunk] = (await once(runner.stdout, "data")) as [Buffer];
    const pid = Number(chunk.toString().trim());
    assert.ok(alive(pid));
    runner.kill("SIGTERM");
    const [code] = (await once(runner, "exit")) as [number | null];
    assert.equal(code, 143);
    assert.equal(alive(pid), false);
  });

  it("marks stopping on the first signal and ignores a second signal during shutdown", async () => {
    const script = `
      import { once } from "node:events";
      import { exitOnStopSignals, isStopping, spawnChild } from ${JSON.stringify(childrenModule)};
      exitOnStopSignals();
      const child = spawnChild(
        process.execPath,
        ["-e", "process.on('SIGTERM', () => setTimeout(() => process.exit(0), 200)); console.log('child-ready'); setInterval(() => {}, 1000)"],
        { cwd: process.cwd() },
      );
      child.once("exit", () => {
        console.log("stopping=" + isStopping());
      });
      await once(child.stdout, "data");
      console.log("ready");
      setInterval(() => {}, 1000);
    `;
    const runner = spawn(process.execPath, ["--input-type=module", "-e", script], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    let out = "";
    let err = "";
    runner.stdout.on("data", (chunk: Buffer) => {
      out += chunk.toString();
    });
    runner.stderr.on("data", (chunk: Buffer) => {
      err += chunk.toString();
    });
    await once(runner.stdout, "data");
    const exited = once(runner, "exit");
    runner.kill("SIGTERM");
    await new Promise((resolve) => setTimeout(resolve, 40));
    runner.kill("SIGINT");
    const [code] = (await exited) as [number | null];
    assert.equal(code, 143);
    assert.match(out, /stopping=true/);
    assert.equal(err.match(/stopping \d+ agent processes/g)?.length, 1);
  });
});
