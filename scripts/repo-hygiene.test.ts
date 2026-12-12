import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { lstatSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, it } from "vite-plus/test";
import { gitEnv } from "../src/git/exec.ts";
import { findPackageRoot } from "../src/package-root.ts";
import { FOCUS_MAX_LINES, NOTES_MAX, QUESTIONS_MAX } from "../src/schema/types.ts";

const root = findPackageRoot();

function trackedFiles(): string[] {
  return execFileSync("git", ["ls-files", "-z"], {
    cwd: root,
    encoding: "utf8",
    env: gitEnv(),
  })
    .split("\0")
    .filter(Boolean);
}

const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight"];

function parseWordOrNumber(token: string): number {
  const index = NUMBER_WORDS.indexOf(token.toLowerCase());
  return index === -1 ? Number(token) : index;
}

describe("repo hygiene invariants", () => {
  it("contains no git conflict markers in tracked text files", async () => {
    const conflicts: string[] = [];
    const marker = /^(?:<{7} |={7}$|>{7} )/m;
    for (const rel of trackedFiles()) {
      if (
        rel === "scripts/repo-hygiene.test.ts" ||
        /\.(?:png|jpg|webp|bundle|woff2?)$/i.test(rel)
      ) {
        continue;
      }
      const full = join(root, rel);
      if (!lstatSync(full).isFile()) {
        continue;
      }
      const text = await readFile(full, "utf8");
      if (marker.test(text)) {
        conflicts.push(rel);
      }
    }
    assert.deepEqual(conflicts, []);
  });

  it("keeps UI components free of global stylesheet imports", async () => {
    const offenders: string[] = [];
    const globalCssImport = /^\s*import\s+(?:[^'"]+\s+from\s+)?["']([^'"]+\.css)["']/gm;
    for (const rel of trackedFiles()) {
      if (!rel.startsWith("src/ui/components/") || !rel.endsWith(".tsx")) {
        continue;
      }
      const text = await readFile(join(root, rel), "utf8");
      for (const match of text.matchAll(globalCssImport)) {
        const target = match[1] ?? "";
        if (!target.endsWith(".module.css")) {
          offenders.push(`${rel}: imports global stylesheet ${target}`);
        }
      }
    }
    assert.deepEqual(offenders, []);
  });

  it("keeps src/ui/styles.css free of component-owned descendant selectors", async () => {
    const css = await readFile(join(root, "src/ui/styles.css"), "utf8");
    const stripped = css.replace(/\/\*[\s\S]*?\*\//g, "");
    const allowedSelector =
      /^(?:@|to\b|from\b|:root\b|\.dark\b|diffs-container\b|\*|html\b|body\b|#root\b|code\b|pre\b|kbd\b|::view-transition-)/;
    const bad: string[] = [];
    for (const line of stripped.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed.endsWith("{") || trimmed.startsWith("@")) {
        continue;
      }
      const selector = trimmed.slice(0, -1).trim();
      const parts = selector.split(",").map((part) => part.trim());
      for (const part of parts) {
        if (part === "" || allowedSelector.test(part)) {
          continue;
        }
        bad.push(part);
      }
    }
    assert.deepEqual(bad, []);
  });

  it("keeps src/ui/ free of Node-only layer imports", async () => {
    const offenders: string[] = [];
    const nodeLayer = /from\s+["'](?:\.\.\/)+(?:git|server|cli|review)\//g;
    for (const rel of trackedFiles()) {
      if (!rel.startsWith("src/ui/") || !/\.(?:ts|tsx)$/.test(rel) || rel.endsWith(".test.ts")) {
        continue;
      }
      const text = await readFile(join(root, rel), "utf8");
      for (const match of text.matchAll(nodeLayer)) {
        offenders.push(`${rel}: ${match[0]}`);
      }
    }
    assert.deepEqual(offenders, []);
  });

  it("keeps docs/glossary.md schema limits in sync with src/schema/types.ts", async () => {
    const glossary = await readFile(join(root, "docs/glossary.md"), "utf8");
    const checks = [
      {
        name: "QUESTIONS_MAX",
        value: QUESTIONS_MAX,
        pattern: /\*\*Questions\.\*\* At most (\w+) per group/,
      },
      {
        name: "FOCUS_MAX_LINES",
        value: FOCUS_MAX_LINES,
        pattern: /\*\*Focus range\.\*\*[^\n]+at most (\w+) lines/,
      },
      {
        name: "NOTES_MAX",
        value: NOTES_MAX,
        pattern: /\*\*Note\.\*\*[^\n]+At most (\w+) per group/,
      },
    ] as const;
    for (const check of checks) {
      const match = check.pattern.exec(glossary);
      assert.ok(match?.[1], `docs/glossary.md missing phrase for ${check.name}`);
      assert.equal(
        parseWordOrNumber(match[1]),
        check.value,
        `docs/glossary.md says "${match[1]}" for ${check.name}, expected ${check.value}`,
      );
    }
  });
});
