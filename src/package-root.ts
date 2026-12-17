import { existsSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export function findPackageRoot(from = import.meta.url): string {
  for (let dir = dirname(fileURLToPath(from)); ;) {
    const manifestPath = join(dir, "package.json");
    if (existsSync(manifestPath)) {
      const manifest: unknown = JSON.parse(readFileSync(manifestPath, "utf8"));
      if (isRecord(manifest) && manifest.name === "comprehende") return dir;
    }

    const parent = dirname(dir);
    if (parent === dir) throw new Error("could not find the comprehende package root");
    dir = parent;
  }
}

export function readPackageVersion(): string {
  const manifestText = readFileSync(join(findPackageRoot(), "package.json"), "utf8");
  return parsePackageVersion(manifestText);
}

export function parsePackageVersion(text: string): string {
  const parsed: unknown = JSON.parse(text);
  if (!isRecord(parsed) || typeof parsed.version !== "string" || parsed.version === "") {
    throw new Error("package.json version must be a non-empty string");
  }
  return parsed.version;
}

export async function readPackageVersionFromDir(root: string): Promise<string> {
  const manifestText = await readFile(join(root, "package.json"), "utf8");
  return parsePackageVersion(manifestText);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
