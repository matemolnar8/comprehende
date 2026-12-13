import assert from "node:assert/strict";
import { describe, it } from "vite-plus/test";
import { readPackageVersion } from "../package-root.ts";
import { COMMAND_FLAGS, commandUsage, parseArgv, DEFAULT_PORT, type CommandName } from "./args.ts";
import { run } from "./main.ts";

describe("parseArgv", () => {
  it("parses serve flags", () => {
    const req = parseArgv(["serve", "--data", "review.json", "--port", "0", "--open"], "/repo");
    assert.deepEqual(req, {
      kind: "command",
      command: "serve",
      cwd: "/repo",
      data: "review.json",
      port: 0,
      open: true,
    });
  });

  it("parses export flags", () => {
    const req = parseArgv(["export", "--data", "review.json", "--out", "dist/review"], "/repo");
    assert.deepEqual(req, {
      kind: "command",
      command: "export",
      cwd: "/repo",
      data: "review.json",
      out: "dist/review",
    });
  });

  it("parses refresh flags", () => {
    const req = parseArgv(["refresh", "--data", "review.json", "--head", "origin/feat"], "/repo");
    assert.equal(req.kind === "command" && req.command, "refresh");
    assert.equal(req.kind === "command" && req.command === "refresh" && req.head, "origin/feat");
  });

  it("parses review flags", () => {
    const req = parseArgv(
      ["review", "--data", "review.json", "--base", "origin/main", "--head", "HEAD"],
      "/repo",
    );
    assert.deepEqual(req, {
      kind: "command",
      command: "review",
      cwd: "/repo",
      base: "origin/main",
      head: "HEAD",
      data: "review.json",
    });
  });

  it("parses digest, show, and pregroup flags", () => {
    assert.deepEqual(parseArgv(["digest", "--base", "a", "--head", "b"], "/repo"), {
      kind: "command",
      command: "digest",
      cwd: "/repo",
      base: "a",
      head: "b",
    });
    assert.deepEqual(parseArgv(["show", "--hunk", "a.ts@1+2"], "/repo"), {
      kind: "command",
      command: "show",
      cwd: "/repo",
      base: undefined,
      head: undefined,
      show: { kind: "targets", targets: [{ kind: "hunk", ref: "a.ts@1+2" }] },
    });
    assert.deepEqual(parseArgv(["show", "--batch", "1"], "/repo"), {
      kind: "command",
      command: "show",
      cwd: "/repo",
      base: undefined,
      head: undefined,
      show: { kind: "batch", batch: 1 },
    });
    const pregroup = parseArgv(["pregroup", "--data=r.json", "--base", "main"], "/repo");
    assert.deepEqual(pregroup, {
      kind: "command",
      command: "pregroup",
      cwd: "/repo",
      base: "main",
      head: undefined,
      data: "r.json",
      digest: false,
    });
    assert.deepEqual(parseArgv(["pregroup", "--data", "r.json", "--digest"], "/repo"), {
      kind: "command",
      command: "pregroup",
      cwd: "/repo",
      base: undefined,
      head: undefined,
      data: "r.json",
      digest: true,
    });
  });

  it("accepts repeated and mixed --hunk and --file flags on show in order", () => {
    assert.deepEqual(parseArgv(["show", "--hunk", "a.ts@1+1", "--hunk", "b.ts@2+2"], "/repo"), {
      kind: "command",
      command: "show",
      cwd: "/repo",
      base: undefined,
      head: undefined,
      show: {
        kind: "targets",
        targets: [
          { kind: "hunk", ref: "a.ts@1+1" },
          { kind: "hunk", ref: "b.ts@2+2" },
        ],
      },
    });
    assert.deepEqual(parseArgv(["show", "--file", "a.ts", "--file=b.ts"], "/repo"), {
      kind: "command",
      command: "show",
      cwd: "/repo",
      base: undefined,
      head: undefined,
      show: {
        kind: "targets",
        targets: [
          { kind: "file", path: "a.ts" },
          { kind: "file", path: "b.ts" },
        ],
      },
    });
    assert.deepEqual(
      parseArgv(
        ["show", "--file", "a.ts", "--hunk", "b.ts@1+1", "--file", "c.ts", "--hunk=b.ts@20+22"],
        "/repo",
      ),
      {
        kind: "command",
        command: "show",
        cwd: "/repo",
        base: undefined,
        head: undefined,
        show: {
          kind: "targets",
          targets: [
            { kind: "file", path: "a.ts" },
            { kind: "hunk", ref: "b.ts@1+1" },
            { kind: "file", path: "c.ts" },
            { kind: "hunk", ref: "b.ts@20+22" },
          ],
        },
      },
    );
  });

  it("rejects combining --batch with --hunk or --file, and show with no selector", () => {
    assert.deepEqual(parseArgv(["show", "--batch", "1", "--hunk", "a.ts@1+1"]), {
      kind: "error",
      message: "--batch cannot be combined with --hunk or --file.",
    });
    assert.deepEqual(parseArgv(["show", "--file", "a.ts", "--batch", "1"]), {
      kind: "error",
      message: "--batch cannot be combined with --hunk or --file.",
    });
    assert.deepEqual(parseArgv(["show"]), {
      kind: "error",
      message: "show needs --batch <n>, --hunk <ref>, or --file <path>",
    });
  });

  it("rejects repeated single-value flags", () => {
    assert.deepEqual(parseArgv(["serve", "--data", "r.json", "--port", "1", "--port", "2"]), {
      kind: "error",
      message: "--port given more than once. Give one --port per serve call.",
    });
    assert.deepEqual(parseArgv(["digest", "--base", "a", "--base", "b"]), {
      kind: "error",
      message: "--base given more than once. Give one --base per digest call.",
    });
    assert.deepEqual(parseArgv(["digest", "--head", "a", "--head", "b"]), {
      kind: "error",
      message: "--head given more than once. Give one --head per digest call.",
    });
    assert.deepEqual(parseArgv(["show", "--batch", "1", "--batch", "2"]), {
      kind: "error",
      message: "--batch given more than once. Give one --batch per show call.",
    });
    assert.deepEqual(parseArgv(["validate", "--data", "a.json", "--data", "b.json"]), {
      kind: "error",
      message: "--data given more than once. Give one --data per validate call.",
    });
    assert.deepEqual(parseArgv(["export", "--data", "r.json", "--out", "a", "--out", "b"]), {
      kind: "error",
      message: "--out given more than once. Give one --out per export call.",
    });
    assert.deepEqual(parseArgv(["serve", "--data", "r.json"]), {
      kind: "command",
      command: "serve",
      cwd: process.cwd(),
      data: "r.json",
      port: DEFAULT_PORT,
      open: false,
    });
  });

  it("rejects flags the command does not take", () => {
    assert.deepEqual(parseArgv(["serve", "--data", "r.json", "--prot", "5"]), {
      kind: "error",
      message: "serve does not take --prot. It takes --data, --port, --open.",
    });
    assert.deepEqual(parseArgv(["pregroup", "--data", "r.json", "--file", "a.ts"]), {
      kind: "error",
      message: "pregroup does not take --file. It takes --base, --head, --data, --digest.",
    });
    assert.deepEqual(parseArgv(["pregroup", "--data", "r.json", "--digest=yes"]), {
      kind: "error",
      message: "--digest takes no value",
    });
    assert.deepEqual(parseArgv(["theme", "--data=r.json"]), {
      kind: "error",
      message: "theme does not take --data. It takes no options.",
    });
    const stray = parseArgv(["validate", "--data", "r.json", "extra"]);
    assert.match(stray.kind === "error" ? stray.message : "", /^Unexpected argument: extra/);
    const valued = parseArgv(["serve", "--data", "r.json", "--open=yes"]);
    assert.deepEqual(valued, { kind: "error", message: "--open takes no value" });
  });
});

describe("run", () => {
  it("prints help and version", async () => {
    const log = console.log;
    const err = console.error;
    const lines: string[] = [];
    console.log = (message?: unknown) => {
      lines.push(String(message));
    };
    console.error = (message?: unknown) => {
      lines.push(String(message));
    };
    try {
      assert.equal(await run(["--help"]), 0);
      assert.equal(await run(["--version"]), 0);
      assert.equal(await run(["nope"]), 1);
      assert.equal(await run(["index"]), 1);
      assert.equal(await run(["review"]), 1);
      const text = lines.join("\n");
      assert.match(text, /Usage: comprehende/);
      assert.match(text, /export/);
      assert.match(text, /review\s+\[--base/);
      assert.doesNotMatch(text, /^\s+index\s/m);
      assert.ok(text.includes(readPackageVersion()));
      assert.match(text, /Unknown command: nope/);
      assert.match(text, /Unknown command: index/);
      assert.match(text, /missing --data <review.json>/);
    } finally {
      console.log = log;
      console.error = err;
    }
  });

  it("prints focused per-subcommand help with examples and exits 0", async () => {
    const commands: readonly CommandName[] = [
      "review",
      "digest",
      "show",
      "pregroup",
      "refresh",
      "validate",
      "serve",
      "export",
      "theme",
    ];
    for (const command of commands) {
      assert.deepEqual(parseArgv([command, "--help"]), { kind: "help", command });
      assert.deepEqual(parseArgv([command, "-h"]), { kind: "help", command });
    }
    assert.deepEqual(parseArgv(["--help"]), { kind: "help" });
    assert.deepEqual(parseArgv(["unknown", "--help"]), { kind: "help" });

    const log = console.log;
    const output = new Map<CommandName, string>();
    try {
      for (const command of commands) {
        const lines: string[] = [];
        console.log = (message?: unknown) => {
          lines.push(String(message));
        };
        assert.equal(await run([command, "--help"]), 0);
        const text = lines.join("\n");
        assert.equal(text, commandUsage(command));
        assert.match(text, new RegExp(`^Usage: comprehende ${command}\\b`));
        assert.match(text, /Examples:/);
        output.set(command, text);
      }
    } finally {
      console.log = log;
    }

    // Rename hunk ref quoting example must be documented on show and validate.
    assert.match(output.get("show") ?? "", /-> .*@1\+1/);
    assert.match(output.get("validate") ?? "", /old -> new@1\+1/);

    // Every --flag documented in a command's Options block matches COMMAND_FLAGS[command].
    for (const command of commands) {
      const optionsBlock =
        (output.get(command) ?? "").split("Options:\n")[1]?.split("\n\nExamples:")[0] ?? "";
      const listed = [...optionsBlock.matchAll(/^\s+--([a-z]+)/gm)].map((match) => match[1]);
      assert.deepEqual(listed, [...COMMAND_FLAGS[command]]);
    }
  });
});
