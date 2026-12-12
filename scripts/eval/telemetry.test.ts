import assert from "node:assert/strict";
import { describe, it } from "vite-plus/test";
import {
  MAX_VALIDATE_ERRORS,
  VALIDATE_ERROR_MAX,
  classifyShellCommand,
  clipValidateError,
  emptyCommandCounts,
  firstValidateErrorLine,
  formatCommandCounts,
  isShellTool,
  pushValidateError,
  recordShellCommand,
  sumCommandCounts,
} from "./telemetry.ts";

describe("classifyShellCommand", () => {
  it("classifies a long Step-5 heredoc + validate command without false hits from JSON prose", () => {
    const bigBody = JSON.stringify(
      {
        version: 1,
        title: "Use pregroup --digest and show --batch",
        summary: "Also explains git grep and show --file --hunk behavior.",
        padding: "x".repeat(4000),
      },
      null,
      2,
    );
    const cmd = [
      `cat > "$REVIEW_DIR/review.json" <<'EOF'`,
      bigBody,
      "EOF",
      `npx comprehende@0.16.0 validate --data "$REVIEW_DIR/review.json"`,
    ].join("\n");
    assert.ok(cmd.length > 200);
    assert.deepEqual(classifyShellCommand(cmd), ["validate"]);
  });

  it("handles indented heredocs and PowerShell here-strings before validate", () => {
    const indented = [
      "cat > review.json <<-'END_JSON'",
      '\t{"summary": "pregroup and git grep"}',
      "\tEND_JSON",
      "node /tmp/eval/cli/dist/cli/main.js validate --data review.json",
    ].join("\n");
    assert.deepEqual(classifyShellCommand(indented), ["validate"]);

    const powershell = [
      "@'",
      '{"summary": "show --batch and git grep"}',
      "'@ | Set-Content -Path review.json",
      "& node /tmp/eval/cli/dist/cli/main.js validate --data review.json",
    ].join("\n");
    assert.deepEqual(classifyShellCommand(powershell), ["validate"]);
  });

  it("classifies a Step-2 compound pregroup block as pregroup", () => {
    const step2 = [
      'REVIEW_DIR=$(mktemp -d) && git rev-parse --verify "abc^{commit}" && {',
      '  node "/tmp/my dir/cli/dist/cli/main.js" pregroup --base abc --head def --data "$REVIEW_DIR/review.json" --digest',
      '  cat "$REVIEW_DIR/review.json"',
      "  git log --format='%s' abc..def",
      "}",
    ].join("\n");
    assert.deepEqual(classifyShellCommand(step2), ["pregroup"]);
  });

  it("distinguishes show --batch from show --file and show --hunk", () => {
    assert.deepEqual(
      classifyShellCommand("node dist/cli/main.js show --base a --head b --batch 1"),
      ["showBatch"],
    );
    assert.deepEqual(
      classifyShellCommand("npx -y comprehende@0.16.0 show --base a --head b --batch=2"),
      ["showBatch"],
    );
    assert.deepEqual(
      classifyShellCommand('node dist/cli/main.js show --base a --head b --file "src/a.ts"'),
      ["showTarget"],
    );
    assert.deepEqual(
      classifyShellCommand('comprehende show --base a --head b --hunk "src/a.ts@1+1"'),
      ["showTarget"],
    );
    assert.deepEqual(
      classifyShellCommand(
        "node dist/cli/main.js show \\\n  --base a \\\n  --head b \\\n  --hunk=src/a.ts@1+1",
      ),
      ["showTarget"],
    );
  });

  it("classifies git grep variants and counts a batched git grep shell call once", () => {
    assert.deepEqual(classifyShellCommand('git grep -n "foo" HEAD'), ["grep"]);
    assert.deepEqual(classifyShellCommand("git -C /tmp/repo grep -E 'foo|bar' abc123"), ["grep"]);
    assert.deepEqual(classifyShellCommand("git --no-pager grep foo HEAD | head -n 40"), ["grep"]);
    const batched = [
      'git grep -n "symOne" HEAD',
      'git grep -n "symTwo" HEAD',
      'git grep -n "symThree" HEAD',
    ].join("\n");
    const counts = emptyCommandCounts();
    recordShellCommand(counts, batched);
    assert.equal(counts.grep, 1);
    assert.equal(counts.other, 0);
  });

  it("records every distinct category in a compound shell call", () => {
    const compound =
      "node dist/cli/main.js show --base a --head b --batch 1 && git grep -n foo HEAD 2>&1";
    assert.deepEqual(classifyShellCommand(compound), ["showBatch", "grep"]);
  });

  it("does not misclassify git show, piped grep, echo, or comments", () => {
    assert.deepEqual(classifyShellCommand("git show HEAD:src/a.ts"), ["other"]);
    assert.deepEqual(classifyShellCommand("cat review.json | grep validate"), ["other"]);
    assert.deepEqual(classifyShellCommand('echo "npx comprehende validate"'), ["other"]);
    assert.deepEqual(classifyShellCommand("# npx comprehende validate\ntail -c +10001 out.txt"), [
      "other",
    ]);
  });
});

describe("telemetry helpers", () => {
  it("recognizes shell tool names across harnesses", () => {
    assert.equal(isShellTool("Bash"), true);
    assert.equal(isShellTool("shell"), true);
    assert.equal(isShellTool("exec_command"), true);
    assert.equal(isShellTool("read_file"), false);
    assert.equal(isShellTool("grep"), false);
  });

  it("clips validate errors and skips bare exit-code header lines", () => {
    const long = "e".repeat(VALIDATE_ERROR_MAX + 50);
    const clipped = clipValidateError(long);
    assert.equal(clipped?.length, VALIDATE_ERROR_MAX);
    assert.ok(clipped?.endsWith("..."));
    assert.equal(clipValidateError("   \n "), undefined);

    assert.equal(
      firstValidateErrorLine("Exit code 1\nUnassigned hunks: src/a.ts@1+1\nMore details"),
      "Unassigned hunks: src/a.ts@1+1",
    );
    assert.equal(firstValidateErrorLine("Exit code 1"), "Exit code 1");

    const errors: string[] = [];
    for (let i = 0; i < MAX_VALIDATE_ERRORS + 3; i += 1) {
      pushValidateError(errors, `err ${i}`);
    }
    assert.equal(errors.length, MAX_VALIDATE_ERRORS);
  });

  it("sums and formats command counts concisely", () => {
    assert.equal(sumCommandCounts([undefined, undefined]), undefined);
    const total = sumCommandCounts([
      { pregroup: 1, showBatch: 2, showTarget: 0, grep: 1, validate: 1, other: 0 },
      undefined,
      { pregroup: 1, showBatch: 1, showTarget: 2, grep: 0, validate: 2, other: 1 },
    ]);
    assert.deepEqual(total, {
      pregroup: 2,
      showBatch: 3,
      showTarget: 2,
      grep: 1,
      validate: 3,
      other: 1,
    });
    assert.deepEqual(
      formatCommandCounts({
        pregroup: 1,
        showBatch: 2,
        showTarget: 0,
        grep: 1,
        validate: 1,
        other: 0,
      }),
      ["pregroup 1", "show 2", "grep 1", "val 1"],
    );
    assert.deepEqual(formatCommandCounts(total), [
      "pregroup 2",
      "show 3",
      "show-target 2",
      "grep 1",
      "val 3",
      "other 1",
    ]);
  });
});
