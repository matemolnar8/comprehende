import assert from "node:assert/strict";
import { describe, it } from "vite-plus/test";
import {
  classifyShellCommand,
  clipValidateError,
  emptyCommandCounts,
  firstValidateErrorLine,
  formatCommandCounts,
  isShellTool,
  MAX_VALIDATE_ERRORS,
  pushValidateError,
  recordShellCommand,
  sumCommandCounts,
  VALIDATE_ERROR_MAX,
} from "./telemetry.ts";

describe("classifyShellCommand", () => {
  it("classifies Step-5 heredoc + validate past 200 chars without false hits from JSON body", () => {
    const jsonBody = JSON.stringify(
      {
        version: 1,
        title: "Move pregroup and git grep handling",
        summary: "Uses show --batch and git grep -n foo HEAD in prose.",
        groups: [
          { id: "g1", summary: "Calls node dist/cli/main.js show --file a.ts", hunkRefs: ["a.ts"] },
        ],
        padding: "x".repeat(400),
      },
      null,
      2,
    );
    const step5 = [
      `cat > "$REVIEW_DIR/review.json" <<'EOF'`,
      jsonBody,
      "EOF",
      'node /tmp/eval/cli/dist/cli/main.js validate --data "$REVIEW_DIR/review.json"',
    ].join("\n");
    assert.ok(step5.length > 500);
    assert.deepEqual(classifyShellCommand(step5), ["validate"]);
  });

  it("classifies pregroup, show --batch, show --file/--hunk, git grep, and compound calls", () => {
    assert.deepEqual(
      classifyShellCommand(
        'REVIEW_DIR=$(mktemp -d) && { node /tmp/cli/dist/cli/main.js pregroup --base a --head b --data "$REVIEW_DIR/review.json" --digest; }',
      ),
      ["pregroup"],
    );
    assert.deepEqual(
      classifyShellCommand("npx comprehende@0.16.0 show --base ${BASE} --head ${HEAD} --batch 2"),
      ["showBatch"],
    );
    assert.deepEqual(
      classifyShellCommand(
        'node "/path with spaces/dist/cli/main.js" show --base a --head b --file src/a.ts',
      ),
      ["showTarget"],
    );
    assert.deepEqual(
      classifyShellCommand("npx comprehende@0.16.0 show --base a --head b --hunk src/a.ts@1+1"),
      ["showTarget"],
    );
    assert.deepEqual(
      classifyShellCommand('H=abc; echo "===foo==="; git -C ${REPO} grep -n "foo" "$H" || true'),
      ["grep"],
    );
    assert.deepEqual(
      classifyShellCommand("(node /tmp/cli/dist/cli/main.js validate --data r.json)"),
      ["validate"],
    );
    assert.deepEqual(
      classifyShellCommand("node /tmp/cli/dist/cli/main.js show --batch 1 && git grep -n foo HEAD"),
      ["showBatch", "grep"],
    );
  });

  it("falls back to other for unrelated commands and echo strings", () => {
    assert.deepEqual(classifyShellCommand("git status --short"), ["other"]);
    assert.deepEqual(classifyShellCommand('echo "git grep and pregroup"'), ["other"]);
  });

  it("matches only explicit shell tool names", () => {
    assert.equal(isShellTool("bash"), true);
    assert.equal(isShellTool("Bash"), true);
    assert.equal(isShellTool("shell"), true);
    assert.equal(isShellTool("bash_input"), false);
    assert.equal(isShellTool("read_file"), false);
  });
});

describe("command count helpers and validate error capping", () => {
  it("records, sums, and formats command counts", () => {
    const a = emptyCommandCounts();
    recordShellCommand(a, "node dist/cli/main.js pregroup --digest");
    recordShellCommand(a, "node dist/cli/main.js show --batch 1");
    recordShellCommand(a, "node dist/cli/main.js validate --data r.json");
    assert.deepEqual(formatCommandCounts(a), ["pregroup 1", "show 1", "grep 0", "val 1"]);

    const b = emptyCommandCounts();
    recordShellCommand(b, "node dist/cli/main.js show --file a.ts");
    recordShellCommand(b, "git grep -n foo HEAD");
    recordShellCommand(b, "ls -la");
    assert.deepEqual(sumCommandCounts([undefined, undefined]), undefined);
    assert.deepEqual(sumCommandCounts([a, b, undefined]), {
      pregroup: 1,
      showBatch: 1,
      showTarget: 1,
      grep: 1,
      validate: 1,
      other: 1,
    });
  });

  it("caps validate error length, entry count, and one-line preview", () => {
    assert.equal(clipValidateError("  \n  "), undefined);
    const long = "e".repeat(VALIDATE_ERROR_MAX + 50);
    const clipped = clipValidateError(long);
    assert.equal(clipped?.length, VALIDATE_ERROR_MAX);
    assert.ok(clipped?.endsWith("..."));

    const list: string[] = [];
    for (let i = 0; i < MAX_VALIDATE_ERRORS + 3; i += 1) {
      pushValidateError(list, `error ${i}`);
    }
    assert.equal(list.length, MAX_VALIDATE_ERRORS);
    assert.equal(
      firstValidateErrorLine("Exit code 1\nUnassigned hunks: a.ts@1+1"),
      "Unassigned hunks: a.ts@1+1",
    );
  });
});
