/**
 * `node scripts/eval/fingerprint.ts` prints a hash of every file the graded eval depends on. The
 * eval workflow skips a push whose hash already has a green run, such as a release that only moves
 * the version. It runs before `pnpm install`, so it must import no packages.
 */
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { git } from "../../src/git/exec.ts";
import { applyCliPin } from "../../src/schema/cli-pin.ts";

const SKILL = "skills-next/comprehende/SKILL.md";

/** Broad on purpose: a file listed here by mistake costs one run, a missing one hides a regression. */
const INPUTS = [
  "skills-next",
  "src",
  "scripts/eval",
  "scripts/pages-review.ts",
  "eval",
  ".github/workflows/eval.yml",
  ".node-version",
  "package.json",
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
  "tsconfig.json",
  "vite*.ts",
  // The graded review is JSON. No case opens the UI.
  ":(exclude)src/ui",
  ":(exclude)src/test",
  ":(exclude,glob)**/*.test.ts",
];

/** The eval replaces the pins in SKILL.md with its own build, so a version bump changes nothing. */
function withoutVersion(path: string, bytes: Buffer): string | Buffer {
  if (path === "package.json") {
    return bytes.toString("utf8").replace(/^ {2}"version": "[^"]*",$/m, "");
  }
  return path === SKILL ? applyCliPin(bytes.toString("utf8"), "0.0.0") : bytes;
}

export async function evalFingerprint(root: string): Promise<string> {
  const listed = await git(root, ["ls-files", "-z", "--", ...INPUTS]);
  const hash = createHash("sha256");
  for (const path of listed.split("\0").filter(Boolean).sort()) {
    const content = withoutVersion(path, await readFile(join(root, path)));
    const digest = createHash("sha256").update(content).digest("hex");
    hash.update(`${path}\0${digest}\n`);
  }
  return hash.digest("hex");
}

if (import.meta.main) {
  console.log(await evalFingerprint(join(import.meta.dirname, "../..")));
}
