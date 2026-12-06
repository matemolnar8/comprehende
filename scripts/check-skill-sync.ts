#!/usr/bin/env node

import { skillStructureErrors } from "../src/schema/skill-structure.ts";
import {
  loadStagedSkillSync,
  loadWorkingTreeSkillSync,
  skillSyncErrors,
} from "../src/schema/skill-sync.ts";

const staged = process.argv.includes("--staged");
const input = staged ? loadStagedSkillSync() : await loadWorkingTreeSkillSync();
const errors = [
  ...skillSyncErrors(input),
  ...skillStructureErrors(input.nextFiles).map((error) => `skills-next/comprehende/${error}`),
];
if (errors.length > 0) {
  console.error(errors.join("\n"));
  process.exitCode = 1;
}
