import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { lfsObjectPath } from "../git/blob.ts";
import { git } from "../git/exec.ts";
import type { ExampleRepo } from "./example-repo.ts";
import { encodePng } from "./png.ts";

const GIT_CONFIG = [
  ["user.email", "comprehende@example.com"],
  ["user.name", "Comprehende Fixture"],
  ["commit.gpgsign", "false"],
  ["core.autocrlf", "false"],
] as const;

export async function initEmptyRepo(root: string): Promise<void> {
  await mkdir(root, { recursive: true });
  await git(root, ["init", "-b", "main"]);
  for (const [key, value] of GIT_CONFIG) {
    await git(root, ["config", key, value]);
  }
}

export async function writeRepoFiles(
  root: string,
  files: Record<string, string | Buffer>,
): Promise<void> {
  for (const [relativePath, content] of Object.entries(files)) {
    const absolutePath = join(root, relativePath);
    await mkdir(dirname(absolutePath), { recursive: true });
    await writeFile(absolutePath, content);
  }
}

export async function commitRepo(
  root: string,
  message: string,
  env?: NodeJS.ProcessEnv,
): Promise<string> {
  await git(root, ["add", "-A"]);
  await git(root, ["commit", "-m", message], env === undefined ? undefined : { env });
  return (await git(root, ["rev-parse", "HEAD"])).trim();
}

export type ImageRepo = ExampleRepo & {
  shotOld: Buffer;
  shotNew: Buffer;
  lfsOld: Buffer;
  lfsNew: Buffer;
};

function sha256Hex(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function lfsPointer(bytes: Buffer): string {
  return `version https://git-lfs.github.com/spec/v1\noid sha256:${sha256Hex(bytes)}\nsize ${bytes.length}\n`;
}

async function writeLfsObject(root: string, bytes: Buffer): Promise<void> {
  const objectPath = lfsObjectPath(join(root, ".git"), sha256Hex(bytes));
  await mkdir(dirname(objectPath), { recursive: true });
  await writeFile(objectPath, bytes);
}

export async function createImageRepo(root: string): Promise<ImageRepo> {
  await initEmptyRepo(root);

  const shotOld = screenshotPng("old");
  const shotNew = screenshotPng("new");
  const lfsOld = screenshotPng("lfs-old");
  const lfsNew = screenshotPng("lfs-new");

  await writeRepoFiles(root, {
    "assets/shot.png": shotOld,
    "shots/home.png": lfsPointer(lfsOld),
    "assets/dot.bin": Buffer.from([0x00, 0x01, 0xff]),
    "README.md": "# shots\n",
    // An image that no commit changes. The README at head shows it.
    "docs/arch.png": shotOld,
  });
  await writeLfsObject(root, lfsOld);
  const base = await commitRepo(root, "Base screenshots");

  await writeRepoFiles(root, {
    "assets/shot.png": shotNew,
    "shots/home.png": lfsPointer(lfsNew),
    "assets/dot.bin": Buffer.from([0x00, 0x01, 0xfe]),
    "README.md": "# shots\n\nHead.\n\n![Arch](docs/arch.png)\n",
  });
  await writeLfsObject(root, lfsNew);
  const head = await commitRepo(root, "Update screenshots");

  return { root, base, head, shotOld, shotNew, lfsOld, lfsNew };
}

export function screenshotPng(variant: "old" | "new" | "lfs-old" | "lfs-new"): Buffer {
  const accent: readonly [number, number, number] = variant.endsWith("new")
    ? [61, 79, 216]
    : [26, 127, 55];

  return encodePng(320, 180, (x, y) => {
    if (y < 28) return [24, 28, 36, 255];
    if (x < 64) return [36, 42, 54, 255];
    if (x >= 200 && x < 248 && y >= 70 && y < 118) return [...accent, 255];
    if (variant.startsWith("lfs") && x >= 80 && x < 140 && y >= 120 && y < 150) {
      return variant.endsWith("new") ? [207, 34, 46, 255] : [90, 96, 108, 255];
    }
    return [244, 246, 248, 255];
  });
}

export const LOCKFILE_SECRET = "LOCKFILE_SECRET_LINE_a8f2";
export const APP_SECRET = "APP_SECRET_LINE_b4c1";

function lockfileJson(version: string): string {
  return `{\n  "name": "fixture",\n  "version": "${version}",\n  "marker": "${LOCKFILE_SECRET}",\n  "packages": {\n    "": { "version": "${version}" }\n  }\n}\n`;
}

export async function createLockfileRepo(root: string): Promise<ExampleRepo> {
  await initEmptyRepo(root);

  await writeRepoFiles(root, {
    "src/app.ts": 'export const name = "alpha";\n',
    "package-lock.json": lockfileJson("1"),
    "apps/web/yarn.lock": "old-yarn\n",
    "bun.lockb": Buffer.from([0x00, 0x01, 0xff]),
  });
  const base = await commitRepo(root, "Base with lockfiles");

  await writeRepoFiles(root, {
    "src/app.ts": `export const name = "${APP_SECRET}";\n`,
    "package-lock.json": lockfileJson("2"),
    "apps/web/yarn.lock": "new-yarn\n",
    "bun.lockb": Buffer.from([0x00, 0x01, 0xfe]),
  });
  const head = await commitRepo(root, "Bump app and lockfiles");

  return { root, base, head };
}
