import assert from "node:assert/strict";
import { describe, it } from "vite-plus/test";
import { SKILL_UPDATE_HINT } from "./cli-pin.ts";
import { skillStructureErrors } from "./skill-structure.ts";
import { loadWorkingTreeSkillSync, skillSyncErrors } from "./skill-sync.ts";

const LIMITS = [
  "Group: `questions` (array of at most two strings).",
  "Group `questions` holds at most two questions.",
  "Write a focus range for a hunk longer than 25 lines: at most 25 lines inside one live hunk.",
  "At most three per group.",
].join("\n");

const SKILL = `# Skill

## Workflow

When asked to refresh, read \`references/refresh.md\`.

1. **Read.** Run \`npx comprehende@1.0.0 show --base <base> --head <head> --batch <n>\`, then \`show --hunk "<ref>"\` per cut hunk.

2. **Write.** Then check, as in step 1:

   \`\`\`sh
   npx comprehende@1.0.0 validate --data "$REVIEW_DIR/review.json"
   \`\`\`

## Fields

${LIMITS}

${SKILL_UPDATE_HINT}
`;

const REFRESH = `# Refresh

1. Refresh.

   \`\`\`sh
   <cli> refresh --data "$REVIEW_DIR/review.json"
   \`\`\`

2. Validate, then step 2 of the Workflow.
`;

function errorsWith(patch: Record<string, string | undefined>): string[] {
  const files = new Map(Object.entries({ "SKILL.md": SKILL, "references/refresh.md": REFRESH }));
  for (const [path, text] of Object.entries(patch)) {
    if (text === undefined) {
      files.delete(path);
    } else {
      files.set(path, text);
    }
  }
  return skillStructureErrors(files);
}

describe("skill structure", () => {
  it("passes for the skill in skills-next, which is synced", async () => {
    const input = await loadWorkingTreeSkillSync();
    assert.deepEqual(skillStructureErrors(input.nextFiles), []);
    assert.deepEqual(skillSyncErrors(input), []);
  });

  it("passes a well-formed skill", () => {
    assert.deepEqual(errorsWith({}), []);
  });

  it("fails a step reference with no such step", () => {
    assert.deepEqual(
      errorsWith({ "references/refresh.md": REFRESH.replace("step 2 of", "steps 2 and 7 of") }),
      [
        'references/refresh.md: "steps 2 and 7 of the Workflow" names step 7, but the Workflow has no step 7',
      ],
    );
    assert.deepEqual(errorsWith({ "SKILL.md": SKILL.replace("in step 1", "in step-3") }), [
      'SKILL.md: "step-3" names step 3, but SKILL.md has no step 3',
    ]);
  });

  it("fails steps that skip a number", () => {
    assert.deepEqual(errorsWith({ "SKILL.md": SKILL.replace("2. **Write.**", "3. **Write.**") }), [
      "SKILL.md: steps are numbered 1, 3, not 1 to 2",
      'references/refresh.md: "step 2 of the Workflow" names step 2, but the Workflow has no step 2',
    ]);
    assert.deepEqual(
      errorsWith({ "references/refresh.md": REFRESH.replace("2. Validate", "1. Validate") }),
      ["references/refresh.md: steps are numbered 1, 1, not 1 to 2"],
    );
  });

  it("fails a reference file SKILL.md cannot reach, and a pointer to a missing file", () => {
    assert.deepEqual(errorsWith({ "references/theme.md": "# Theme" }), [
      "references/theme.md is not reachable from SKILL.md",
    ]);
    assert.deepEqual(errorsWith({ "references/refresh.md": undefined }), [
      "SKILL.md points to references/refresh.md, which does not exist",
    ]);
  });

  it("fails a command or flag the CLI does not have", () => {
    assert.deepEqual(
      errorsWith({ "SKILL.md": SKILL.replace("validate --data", "generate --data") }),
      ["SKILL.md: `generate` is not a comprehende command"],
    );
    assert.deepEqual(errorsWith({ "SKILL.md": SKILL.replace("--batch <n>", "--batches <n>") }), [
      "SKILL.md: show does not take --batches. It takes --base, --head, --batch, --hunk, --file.",
    ]);
    assert.deepEqual(errorsWith({ "SKILL.md": SKILL.replace("--hunk", "--hunks") }), [
      "SKILL.md: show does not take --hunks. It takes --base, --head, --batch, --hunk, --file.",
    ]);
  });

  it("fails a version pin in a reference file", () => {
    assert.deepEqual(
      errorsWith({ "references/refresh.md": REFRESH.replace("<cli>", "npx comprehende@1.0.0") }),
      [
        "references/refresh.md pins npx comprehende@<version>; write <cli>, because sync re-pins SKILL.md only",
      ],
    );
  });

  it("fails a number that disagrees with the schema limit", () => {
    assert.deepEqual(
      errorsWith({ "SKILL.md": SKILL.replace("at most two questions", "at most one question") }),
      ['SKILL.md says "one" where the schema\'s QUESTIONS_MAX is 2'],
    );
    assert.deepEqual(errorsWith({ "SKILL.md": SKILL.replace("At most three per group.", "") }), [
      "SKILL.md no longer matches /At most (\\w+) per group/; update SCHEMA_LIMITS for NOTES_MAX",
    ]);
  });

  it("fails PowerShell step headings that miss a step with a sh block", () => {
    const powershell = "# PowerShell\n\n## Workflow step 2\n\n## Refresh step 1\n";
    const linked = SKILL.replace("## Fields", "Read `references/powershell.md`.\n\n## Fields");
    assert.deepEqual(
      errorsWith({ "SKILL.md": linked, "references/powershell.md": powershell }),
      [],
    );
    assert.deepEqual(
      errorsWith({
        "SKILL.md": linked,
        "references/powershell.md": powershell.replace("Workflow step 2", "Workflow step 1"),
      }),
      [
        'references/powershell.md has "## Workflow step" headings for 1, but the Workflow steps with a sh block are 2',
      ],
    );
  });

  it("fails when the update hint rewritten by install-local-skill.ts changes", () => {
    assert.deepEqual(errorsWith({ "SKILL.md": SKILL.replace("Do not run that command.", "") }), [
      "SKILL.md update hint changed; adjust SKILL_UPDATE_HINT and scripts/install-local-skill.ts",
    ]);
  });

  it("fails when the skill names repo internals or ecosystem lockfiles", () => {
    assert.deepEqual(
      errorsWith({ "SKILL.md": `${SKILL}\nSee src/review/coverage.ts for details.\n` }),
      ['SKILL.md: names this repo\'s internals ("src/review"); skill rules must fit any repo'],
    );
    assert.deepEqual(
      errorsWith({ "SKILL.md": `${SKILL}\nCheck \`src/schema/\` and \`src/cli/\`.\n` }),
      ['SKILL.md: names this repo\'s internals ("src/schema"); skill rules must fit any repo'],
    );
    assert.deepEqual(errorsWith({ "SKILL.md": `${SKILL}\nSkip pnpm-lock.yaml automatically.\n` }), [
      'SKILL.md: lists ecosystem lockfile "pnpm-lock.yaml"; take lockfiles from the diff instead',
    ]);
    assert.deepEqual(errorsWith({ "SKILL.md": `${SKILL}\nSkip bun.lock too.\n` }), [
      'SKILL.md: lists ecosystem lockfile "bun.lock"; take lockfiles from the diff instead',
    ]);
  });
});
