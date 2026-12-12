import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, it } from "vite-plus/test";
import { createExampleRepo } from "../test/example-repo.ts";
import { git, gitEnv } from "./exec.ts";

const roots: string[] = [];

afterAll(() => {
  for (const root of roots) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe("git exec", () => {
  it("uses cwd when GIT_DIR and GIT_WORK_TREE point at another repository", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-gitenv-"));
    roots.push(root);
    const other = await createExampleRepo(join(root, "other"));
    const previousDir = process.env.GIT_DIR;
    const previousWorkTree = process.env.GIT_WORK_TREE;
    process.env.GIT_DIR = join(other.root, ".git");
    process.env.GIT_WORK_TREE = other.root;
    try {
      const target = await createExampleRepo(join(root, "target"));
      const top = (await git(target.root, ["rev-parse", "--show-toplevel"])).trim();
      assert.equal(realpathSync(top), realpathSync(target.root));
      assert.notEqual(realpathSync(top), realpathSync(other.root));
    } finally {
      restoreEnv("GIT_DIR", previousDir);
      restoreEnv("GIT_WORK_TREE", previousWorkTree);
    }
  });

  it("sets GIT_TERMINAL_PROMPT=0 in gitEnv and passes it to git commands", async () => {
    assert.equal(gitEnv({}).GIT_TERMINAL_PROMPT, "0");
    assert.equal(gitEnv({ GIT_TERMINAL_PROMPT: "1" }).GIT_TERMINAL_PROMPT, "0");

    const root = await mkdtemp(join(tmpdir(), "comprehende-gitprompt-"));
    roots.push(root);
    const repo = await createExampleRepo(join(root, "repo"));
    const previous = process.env.GIT_TERMINAL_PROMPT;
    process.env.GIT_TERMINAL_PROMPT = "1";
    try {
      const value = await git(repo.root, [
        "-c",
        `alias.printprompt=!${JSON.stringify(process.execPath)} -e "process.stdout.write(process.env.GIT_TERMINAL_PROMPT ?? '')"`,
        "printprompt",
      ]);
      assert.equal(value, "0");
    } finally {
      restoreEnv("GIT_TERMINAL_PROMPT", previous);
    }
  });
});

function restoreEnv(key: string, previous: string | undefined): void {
  if (previous === undefined) {
    delete process.env[key];
    return;
  }
  process.env[key] = previous;
}
