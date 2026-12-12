import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, describe, it } from "vite-plus/test";
import { loadThemes } from "../api/theme.ts";
import { run } from "./main.ts";

const execFileAsync = promisify(execFile);
const roots: string[] = [];

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

async function makeTempRepo(): Promise<{ repo: string; home: string }> {
  const root = await realpath(await mkdtemp(join(tmpdir(), "comprehende-cli-theme-")));
  roots.push(root);
  const repo = join(root, "repo");
  const home = join(root, "home");
  await Promise.all([
    mkdir(join(repo, ".comprehende"), { recursive: true }),
    mkdir(home, { recursive: true }),
  ]);
  await execFileAsync("git", ["init", "-q"], { cwd: repo });
  return { repo, home };
}

async function runTheme(
  repo: string,
  home: string,
): Promise<{ code: number; stdout: string; stderr: string }> {
  const log = console.log;
  const err = console.error;
  const outLines: string[] = [];
  const errLines: string[] = [];
  console.log = (message?: unknown) => {
    outLines.push(String(message));
  };
  console.error = (message?: unknown) => {
    errLines.push(String(message));
  };
  const prevHome = process.env.HOME;
  const prevUserProfile = process.env.USERPROFILE;
  process.env.HOME = home;
  process.env.USERPROFILE = home;
  try {
    const code = await run(["theme"], { cwd: repo });
    return { code, stdout: outLines.join("\n"), stderr: errLines.join("\n") };
  } finally {
    if (prevHome === undefined) {
      delete process.env.HOME;
    } else {
      process.env.HOME = prevHome;
    }
    if (prevUserProfile === undefined) {
      delete process.env.USERPROFILE;
    } else {
      process.env.USERPROFILE = prevUserProfile;
    }
    console.log = log;
    console.error = err;
  }
}

describe("comprehende theme CLI contrast checking", { concurrent: false }, () => {
  it("warns with exact ratios and still exits 0 when a theme has low contrast", async () => {
    const { repo, home } = await makeTempRepo();
    const themePath = join(repo, ".comprehende/theme.json");
    await writeFile(
      themePath,
      JSON.stringify({
        light: { background: "#ffffff", primary: "#fbbf24" },
      }),
    );

    // serve/export still load the theme without throwing
    const loaded = await loadThemes(repo, home);
    assert.equal(loaded.length, 1);

    const result = await runTheme(repo, home);
    assert.equal(result.code, 0);
    assert.equal(result.stdout, `ok  project  ${themePath}`);
    assert.match(result.stderr, /contrast warning\s+project/);
    assert.ok(
      result.stderr.includes(
        "light: primary (#fbbf24) on background (#ffffff) = 1.67:1 (need >= 4.5:1)",
      ),
      result.stderr,
    );
  });

  it("warns on partial theme clashes against built-in defaults", async () => {
    const { repo, home } = await makeTempRepo();
    const themePath = join(repo, ".comprehende/theme.json");
    await writeFile(
      themePath,
      JSON.stringify({
        dark: { primary: "#1a1e27" },
      }),
    );

    const result = await runTheme(repo, home);
    assert.equal(result.code, 0);
    assert.equal(result.stdout, `ok  project  ${themePath}`);
    assert.ok(
      result.stderr.includes("dark: primary (#1a1e27) on background (#12151c)"),
      result.stderr,
    );
    assert.ok(
      result.stderr.includes("dark: primary (#1a1e27) on card (#1a1e27) = 1.00:1"),
      result.stderr,
    );
  });

  it("prints ok and exits 0 when all contrast pairs pass", async () => {
    const { repo, home } = await makeTempRepo();
    const themePath = join(repo, ".comprehende/theme.json");
    await writeFile(
      themePath,
      JSON.stringify({
        light: { background: "#ffffff", primary: "#b45309", "primary-foreground": "#ffffff" },
        dark: { background: "#0f172a", primary: "#fbbf24", "primary-foreground": "#020617" },
      }),
    );

    const result = await runTheme(repo, home);
    assert.equal(result.code, 0);
    assert.equal(result.stdout, `ok  project  ${themePath}`);
    assert.equal(result.stderr, "");
  });

  it("warns without crashing when a colour syntax cannot be parsed", async () => {
    const { repo, home } = await makeTempRepo();
    const themePath = join(repo, ".comprehende/theme.json");
    await writeFile(
      themePath,
      JSON.stringify({
        light: { primary: "oklch(0.7, 0.15, 70)" },
      }),
    );

    const result = await runTheme(repo, home);
    assert.equal(result.code, 0);
    assert.equal(result.stdout, `ok  project  ${themePath}`);
    assert.match(result.stderr, /contrast warning\s+project/);
    assert.match(result.stderr, /unchecked \(could not parse primary\)/);
  });
});
