import assert from "node:assert/strict";
import { describe, it } from "vite-plus/test";
import { parseUnifiedDiff } from "../git/diff.ts";
import { numberedPatch } from "./show.ts";

describe("numberedPatch", () => {
  it("prints old and new numbers before each line and keeps git's no-newline marker", () => {
    const [file] = parseUnifiedDiff(
      [
        "diff --git a/a.txt b/a.txt",
        "--- a/a.txt",
        "+++ b/a.txt",
        "@@ -9,2 +9,2 @@ head",
        " keep",
        "-old",
        "\\ No newline at end of file",
        "+new",
        "\\ No newline at end of file",
        "",
      ].join("\n"),
    );
    assert.ok(file);
    assert.equal(
      numberedPatch(file, file.hunks),
      [
        "diff --git a/a.txt b/a.txt",
        "--- a/a.txt",
        "+++ b/a.txt",
        "@@ -9,2 +9,2 @@ head",
        " 9  9  keep",
        "10    -old",
        "      \\ No newline at end of file",
        "   10 +new",
        "      \\ No newline at end of file",
        "",
      ].join("\n"),
    );
  });

  it("uses one column for pure-added files", () => {
    const lines = Array.from({ length: 10 }, (_, i) => `+line ${i + 1}`);
    const [file] = parseUnifiedDiff(
      [
        "diff --git a/added.txt b/added.txt",
        "new file mode 100644",
        "--- /dev/null",
        "+++ b/added.txt",
        "@@ -0,0 +1,10 @@",
        ...lines,
        "\\ No newline at end of file",
        "",
      ].join("\n"),
    );
    assert.ok(file);
    assert.equal(file.status, "added");
    assert.equal(
      numberedPatch(file, file.hunks),
      [
        "diff --git a/added.txt b/added.txt",
        "new file mode 100644",
        "--- /dev/null",
        "+++ b/added.txt",
        "@@ -0,0 +1,10 @@",
        " 1 +line 1",
        " 2 +line 2",
        " 3 +line 3",
        " 4 +line 4",
        " 5 +line 5",
        " 6 +line 6",
        " 7 +line 7",
        " 8 +line 8",
        " 9 +line 9",
        "10 +line 10",
        "   \\ No newline at end of file",
        "",
      ].join("\n"),
    );
  });

  it("uses one column for pure-deleted files", () => {
    const lines = Array.from({ length: 10 }, (_, i) => `-line ${i + 1}`);
    const [file] = parseUnifiedDiff(
      [
        "diff --git a/gone.txt b/gone.txt",
        "deleted file mode 100644",
        "--- a/gone.txt",
        "+++ /dev/null",
        "@@ -1,10 +0,0 @@",
        ...lines,
        "\\ No newline at end of file",
        "",
      ].join("\n"),
    );
    assert.ok(file);
    assert.equal(file.status, "deleted");
    assert.equal(
      numberedPatch(file, file.hunks),
      [
        "diff --git a/gone.txt b/gone.txt",
        "deleted file mode 100644",
        "--- a/gone.txt",
        "+++ /dev/null",
        "@@ -1,10 +0,0 @@",
        " 1 -line 1",
        " 2 -line 2",
        " 3 -line 3",
        " 4 -line 4",
        " 5 -line 5",
        " 6 -line 6",
        " 7 -line 7",
        " 8 -line 8",
        " 9 -line 9",
        "10 -line 10",
        "   \\ No newline at end of file",
        "",
      ].join("\n"),
    );
  });

  it("keeps both columns for renamed files with edits", () => {
    const [file] = parseUnifiedDiff(
      [
        "diff --git a/old.txt b/new.txt",
        "similarity index 75%",
        "rename from old.txt",
        "rename to new.txt",
        "--- a/old.txt",
        "+++ b/new.txt",
        "@@ -1,2 +1,2 @@",
        " keep",
        "-old",
        "+new",
        "",
      ].join("\n"),
    );
    assert.ok(file);
    assert.equal(file.status, "renamed");
    assert.equal(
      numberedPatch(file, file.hunks),
      [
        "diff --git a/old.txt b/new.txt",
        "similarity index 75%",
        "rename from old.txt",
        "rename to new.txt",
        "--- a/old.txt",
        "+++ b/new.txt",
        "@@ -1,2 +1,2 @@",
        "1 1  keep",
        "2   -old",
        "  2 +new",
        "",
      ].join("\n"),
    );
  });
});
