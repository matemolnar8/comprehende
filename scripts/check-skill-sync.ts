#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import { gitEnv } from "../src/git/exec.ts";
import { reviewJsonSchemaText } from "../src/schema/review.ts";
import { skillStructureErrors } from "../src/schema/skill-structure.ts";
import {
  loadStagedSkillSync,
  loadWorkingTreeSkillSync,
  skillSyncErrors,
} from "../src/schema/skill-sync.ts";

const SCHEMA_SOURCE_FILES = [
  "src/schema/review.ts",
  "src/schema/types.ts",
  "src/schema/identity.ts",
  "src/schema/source.ts",
] as const;

const staged = process.argv.includes("--staged");
const input = staged ? loadStagedSkillSync() : await loadWorkingTreeSkillSync();

function stagedExpectedSchema(): string | undefined {
  if (!staged) {
    return reviewJsonSchemaText();
  }
  const schemaChanged =
    execFileSync(
      "git",
      [
        "diff",
        "--cached",
        "--name-only",
        "--",
        ...SCHEMA_SOURCE_FILES,
        "src/schema/review.schema.json",
      ],
      { encoding: "utf8", env: gitEnv() },
    ).trim() !== "";
  if (!schemaChanged) {
    return undefined;
  }
  const unstagedSources = execFileSync(
    "git",
    ["diff", "--name-only", "--", ...SCHEMA_SOURCE_FILES],
    { encoding: "utf8", env: gitEnv() },
  )
    .trim()
    .split("\n")
    .filter(Boolean);
  if (unstagedSources.length > 0) {
    console.error(
      `warning: skipping staged review.schema.json freshness check because ${unstagedSources.join(", ")} have unstaged edits; run pnpm check:skill after staging all schema changes`,
    );
    return undefined;
  }
  return reviewJsonSchemaText();
}

const expectedSchema = stagedExpectedSchema();
const errors = [
  ...skillSyncErrors({
    ...input,
    ...(expectedSchema === undefined ? {} : { expectedSchema }),
  }),
  ...skillStructureErrors(input.nextFiles).map((error) => `skills-next/comprehende/${error}`),
];
if (errors.length > 0) {
  console.error(errors.join("\n"));
  process.exitCode = 1;
}
