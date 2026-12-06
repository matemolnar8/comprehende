import assert from "node:assert/strict";
import { describe, it } from "vite-plus/test";
import { findPackageRoot } from "../src/package-root.ts";
import { docClaimErrors, repoDocErrors, type Repo } from "./docs-claims.ts";

const FILES = ["README.md", "package.json", "src/cli/main.ts", "docs/eval.md"];

const repo: Repo = {
  files: FILES,
  exists: (path) => FILES.includes(path) || FILES.some((file) => file.startsWith(`${path}/`)),
  ignored: (path) => path.startsWith("eval/runs"),
  lineCount: (path) => (path === "src/cli/main.ts" ? 10 : undefined),
  scripts: new Set(["build", "check:skill"]),
};

describe("doc claims", () => {
  it("finds no broken claim in this repo's Markdown", () => {
    assert.deepEqual(repoDocErrors(findPackageRoot()), []);
  });

  it("passes claims that hold, and words that do not claim a repo path", () => {
    const text = [
      "See `src/cli/main.ts:10`, `src/cli/`, `README.md`, and [eval](./eval.md).",
      "Run `pnpm build`, `pnpm run check:skill`, or `pnpm install`.",
      "Not paths: `src/<name>.ts`, `lib/x.ts`, `src/*.ts`, `eval/runs/<stamp>`, `eval/runs`.",
      "[site](https://example.com) and [top](#top).",
    ].join("\n");
    assert.deepEqual(docClaimErrors("docs/x.md", text, repo), []);
  });

  it("fails a missing path, a line past the end, a broken link, and an unknown script", () => {
    const text = [
      "Edit `src/cli/gone.ts`, `src/cli/main.ts:11` and `src/cli/main.ts:9-12`.",
      "Read [the guide](../CONTRIBUTING.md).",
      "```sh\npnpm generate\n```",
    ].join("\n");
    assert.deepEqual(docClaimErrors("docs/x.md", text, repo), [
      "docs/x.md: `src/cli/gone.ts` does not exist",
      "docs/x.md: `src/cli/main.ts:11` points past the end of src/cli/main.ts (10 lines)",
      "docs/x.md: `src/cli/main.ts:9-12` points past the end of src/cli/main.ts (10 lines)",
      "docs/x.md: link ../CONTRIBUTING.md does not exist",
      "docs/x.md: `pnpm generate` is not a package.json script",
    ]);
  });
});
