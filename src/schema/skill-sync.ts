import { execFileSync } from "node:child_process";
import { cp, copyFile, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, posix, relative, sep } from "node:path";
import { gitEnv } from "../git/exec.ts";
import {
  findPackageRoot,
  parsePackageVersion,
  readPackageVersionFromDir,
} from "../package-root.ts";
import { applyCliPin, cliPinErrors, listedCliPins } from "./cli-pin.ts";
import { skillPaths } from "./skill-paths.ts";

export type SkillSyncInput = {
  version: string;
  canonicalSchema: string;
  /** Generated schema text from `review.ts`. Checked when present so edits to `src/schema/` cannot commit a stale JSON Schema. */
  expectedSchema?: string;
  nextSchema: string;
  nextSkillMd: string;
  nextFiles: Map<string, string>;
  installedFiles: Map<string, string>;
  publishedSkillMd: string;
};

export function skillSyncErrors(input: SkillSyncInput): string[] {
  const errors: string[] = [];

  if (input.expectedSchema !== undefined && input.canonicalSchema !== input.expectedSchema) {
    errors.push(
      "src/schema/review.schema.json drifted from src/schema/review.ts. Run: pnpm generate:schema && pnpm sync:skill",
    );
  }
  if (input.nextSchema !== input.canonicalSchema) {
    errors.push(
      "skills-next/comprehende/references/review.schema.json drifted. Run: pnpm sync:skill",
    );
  }

  for (const error of cliPinErrors(input.nextSkillMd, input.version)) {
    errors.push(`skills-next/comprehende/${error}`);
  }
  if (listedCliPins(input.publishedSkillMd).length === 0) {
    errors.push("skills/comprehende/SKILL.md must pin npx comprehende@<version>");
  }

  const nextKeys = [...input.nextFiles.keys()].sort();
  const installedKeys = [...input.installedFiles.keys()].sort();
  if (nextKeys.join("\n") !== installedKeys.join("\n")) {
    return [
      ...errors,
      ".agents/skills/comprehende is not a copy of skills-next/comprehende. Run: pnpm sync:skill",
    ];
  }

  for (const relativePath of nextKeys) {
    if (input.nextFiles.get(relativePath) !== input.installedFiles.get(relativePath)) {
      errors.push(
        `${relativePath} differs between skills-next/ and .agents/. Run: pnpm sync:skill`,
      );
    }
  }

  return errors;
}

export async function loadWorkingTreeSkillSync(root = findPackageRoot()): Promise<SkillSyncInput> {
  const paths = skillPaths(root);
  const [version, canonicalSchema, nextFiles, installedFiles, publishedSkillMd] = await Promise.all(
    [
      readPackageVersionFromDir(root),
      readFile(paths.canonicalSchema, "utf8"),
      readTree(paths.nextSkill),
      readTree(paths.installedSkill),
      readFile(join(paths.publishedSkill, "SKILL.md"), "utf8"),
    ],
  );

  return {
    version,
    canonicalSchema,
    nextSchema: nextFiles.get("references/review.schema.json") ?? "",
    nextSkillMd: nextFiles.get("SKILL.md") ?? "",
    nextFiles,
    installedFiles,
    publishedSkillMd,
  };
}

export function loadStagedSkillSync(root = findPackageRoot()): SkillSyncInput {
  const showStaged = (path: string) => {
    try {
      return execFileSync("git", ["show", `:${path}`], {
        cwd: root,
        encoding: "utf8",
        env: gitEnv(),
      });
    } catch {
      throw new Error(`staged file missing: ${path}`);
    }
  };

  const readStagedTree = (prefix: string) => {
    const listed = execFileSync("git", ["ls-files", "-z", "--", prefix], {
      cwd: root,
      encoding: "utf8",
      env: gitEnv(),
    });
    const entries = listed
      .split("\0")
      .filter(Boolean)
      .map((fullPath): [string, string] => [
        posix.relative(prefix, fullPath),
        showStaged(fullPath),
      ]);
    return new Map(entries);
  };

  const nextFiles = readStagedTree("skills-next/comprehende");
  const installedFiles = readStagedTree(".agents/skills/comprehende");

  return {
    version: parsePackageVersion(showStaged("package.json")),
    canonicalSchema: showStaged("src/schema/review.schema.json"),
    nextSchema: nextFiles.get("references/review.schema.json") ?? "",
    nextSkillMd: nextFiles.get("SKILL.md") ?? "",
    nextFiles,
    installedFiles,
    publishedSkillMd: showStaged("skills/comprehende/SKILL.md"),
  };
}

export async function syncNextSkill(options?: {
  root?: string;
  release?: boolean;
}): Promise<string[]> {
  const root = options?.root ?? findPackageRoot();
  const paths = skillPaths(root);
  const version = await readPackageVersionFromDir(root);
  const skillFile = join(paths.nextSkill, "SKILL.md");

  await mkdir(dirname(paths.nextSchema), { recursive: true });
  await copyFile(paths.canonicalSchema, paths.nextSchema);

  const original = await readFile(skillFile, "utf8");
  const pinned = applyCliPin(original, version);
  const pinProblems = cliPinErrors(pinned, version);
  if (pinProblems.length > 0) throw new Error(pinProblems.join("\n"));
  if (pinned !== original) await writeFile(skillFile, pinned);

  const replaceDir = async (from: string, to: string) => {
    await rm(to, { recursive: true, force: true });
    await cp(from, to, { recursive: true });
  };
  await replaceDir(paths.nextSkill, paths.installedSkill);

  const logs = [
    `copied ${paths.canonicalSchema} -> ${paths.nextSchema}`,
    `pinned npx comprehende@${version} in ${skillFile}`,
    `copied ${paths.nextSkill} -> ${paths.installedSkill}`,
  ];
  if (options?.release) {
    await replaceDir(paths.nextSkill, paths.publishedSkill);
    logs.push(`copied ${paths.nextSkill} -> ${paths.publishedSkill}`);
  }
  return logs;
}

async function readTree(dir: string): Promise<Map<string, string>> {
  const files = new Map<string, string>();
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const fullPath = join(entry.parentPath, entry.name);
    const relativePath = relative(dir, fullPath).split(sep).join("/");
    files.set(relativePath, await readFile(fullPath, "utf8"));
  }
  return files;
}
