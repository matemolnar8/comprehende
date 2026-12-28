import { execFileSync } from "node:child_process";
import { readdirSync, statSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { THEME_FILE } from "../src/api/theme.ts";
import { startServer } from "../src/server/http.ts";
import { buildExampleFixture } from "../scripts/build-fixture.ts";
import { UI_TEST_DATA_ENV, UI_TEST_REPO_ENV, UI_TEST_URL_ENV } from "./helpers.ts";

const packageRoot = join(import.meta.dirname, "..");

const BUILD_INPUT_FILES = [
  "package.json",
  "pnpm-lock.yaml",
  "tsconfig.json",
  "vite.config.ts",
  "vite-shiki-langs.ts",
  "vite-ui-assets.ts",
] as const;

// The fixture repo's project theme. The UI must paint it from the first frame that shows the review.
const THEME = { light: { background: "#fdf6e3" } };

function newestMtime(path: string): number {
  const st = statSync(path, { throwIfNoEntry: false });
  if (st === undefined) {
    return 0;
  }
  if (!st.isDirectory()) {
    return st.mtimeMs;
  }
  let max = st.mtimeMs;
  for (const entry of readdirSync(path, { withFileTypes: true })) {
    const child = join(path, entry.name);
    if (entry.isDirectory()) {
      max = Math.max(max, newestMtime(child));
    } else if (entry.isFile()) {
      max = Math.max(max, statSync(child).mtimeMs);
    }
  }
  return max;
}

function needsBuild(): boolean {
  let oldestOutput = Number.POSITIVE_INFINITY;
  for (const rel of ["dist/ui/index.html", "dist/cli/main.js"]) {
    const st = statSync(join(packageRoot, rel), { throwIfNoEntry: false });
    if (st === undefined) {
      return true;
    }
    oldestOutput = Math.min(oldestOutput, st.mtimeMs);
  }
  let newestInput = newestMtime(join(packageRoot, "src"));
  for (const file of BUILD_INPUT_FILES) {
    newestInput = Math.max(newestInput, newestMtime(join(packageRoot, file)));
  }
  return newestInput > oldestOutput;
}

export default async function globalSetup(): Promise<() => Promise<void>> {
  if (needsBuild()) {
    execFileSync("pnpm", ["build"], {
      cwd: packageRoot,
      stdio: ["ignore", "ignore", "inherit"],
      shell: process.platform === "win32",
    });
  }
  const dir = await mkdtemp(join(tmpdir(), "comprehende-ui-"));
  try {
    const built = await buildExampleFixture(dir);
    await mkdir(join(built.repo.root, ".comprehende"));
    await writeFile(join(built.repo.root, THEME_FILE), JSON.stringify(THEME));
    const server = await startServer({ cwd: built.repo.root, dataPath: built.dataPath, port: 0 });
    process.env[UI_TEST_URL_ENV] = server.url;
    process.env[UI_TEST_REPO_ENV] = built.repo.root;
    process.env[UI_TEST_DATA_ENV] = built.dataPath;
    return async () => {
      try {
        await new Promise<void>((resolve, reject) => {
          server.server.close((error) => (error ? reject(error) : resolve()));
          server.server.closeAllConnections();
        });
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    };
  } catch (error) {
    await rm(dir, { recursive: true, force: true });
    throw error;
  }
}
