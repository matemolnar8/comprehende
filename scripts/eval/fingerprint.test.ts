import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "vite-plus/test";
import { commitRepo, initEmptyRepo, writeRepoFiles } from "../../src/test/init-repo.ts";
import { tempRoots } from "../../src/test/temp-roots.ts";
import { evalFingerprint } from "./fingerprint.ts";

const roots = tempRoots();

const packageJson = (version: string, zod: string) =>
  `${JSON.stringify({ name: "x", version, dependencies: { zod } }, null, 2)}\n`;

const BASE = {
  "package.json": packageJson("0.17.0", "^4.5.4"),
  "skills-next/comprehende/SKILL.md": "Run `npx comprehende@0.17.0 <cmd>`.\n",
  "src/git/diff.ts": "export const a = 1;\n",
  "src/git/diff.test.ts": "test one\n",
  "src/ui/App.tsx": "ui one\n",
};

describe("evalFingerprint", () => {
  it("ignores a version bump, tests, and the UI, and sees every other input", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-fingerprint-"));
    roots.push(root);
    await initEmptyRepo(root);
    const hashWith = async (files: Record<string, string>): Promise<string> => {
      await writeRepoFiles(root, { ...BASE, ...files });
      await commitRepo(root, "change");
      return evalFingerprint(root);
    };
    const base = await hashWith({});
    const same = {
      "package.json": packageJson("0.18.0", "^4.5.4"),
      "skills-next/comprehende/SKILL.md": "Run `npx comprehende@0.18.0 <cmd>`.\n",
      "src/git/diff.test.ts": "test two\n",
      "src/ui/App.tsx": "ui two\n",
    };
    assert.equal(await hashWith(same), base);
    const changes: Record<string, string>[] = [
      { "package.json": packageJson("0.17.0", "^5.0.0") },
      { "skills-next/comprehende/SKILL.md": "Always run `npx comprehende@0.17.0 <cmd>`.\n" },
      { "src/git/diff.ts": "export const a = 2;\n" },
    ];
    for (const change of changes) {
      assert.notEqual(await hashWith(change), base, Object.keys(change).join());
    }
  });
});
