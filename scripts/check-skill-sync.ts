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

const staged = process.argv.includes("--staged");
const input = staged ? loadStagedSkillSync() : await loadWorkingTreeSkillSync();
const schemaStaged =
  !staged ||
  execFileSync("git", ["diff", "--cached", "--name-only", "--", "src/schema"], {
    encoding: "utf8",
    env: gitEnv(),
  }).trim() !== "";
const errors = [
  ...skillSyncErrors({
    ...input,
    ...(schemaStaged ? { expectedSchema: reviewJsonSchemaText() } : {}),
  }),
  ...skillStructureErrors(input.nextFiles).map((error) => `skills-next/comprehende/${error}`),
];
if (errors.length > 0) {
  console.error(errors.join("\n"));
  process.exitCode = 1;
}
