import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { THEME_FILE } from "../../src/api/theme.ts";
import { startServer } from "../../src/server/http.ts";
import { buildExampleFixture } from "../build-fixture.ts";

const packageRoot = join(import.meta.dirname, "../..");

export const UI_TEST_URL_ENV = "UI_TEST_URL";

// The fixture repo's project theme. The UI must paint it from the first frame that shows the review.
const THEME = { light: { background: "#fdf6e3" } };
export const THEME_BACKGROUND = "rgb(253, 246, 227)";

export default async function globalSetup(): Promise<() => Promise<void>> {
  execFileSync("pnpm", ["build"], {
    cwd: packageRoot,
    stdio: ["ignore", "ignore", "inherit"],
    shell: process.platform === "win32",
  });
  const dir = await mkdtemp(join(tmpdir(), "comprehende-ui-"));
  try {
    const built = await buildExampleFixture(dir);
    await mkdir(join(built.repo.root, ".comprehende"));
    await writeFile(join(built.repo.root, THEME_FILE), JSON.stringify(THEME));
    const server = await startServer({ cwd: built.repo.root, dataPath: built.dataPath, port: 0 });
    process.env[UI_TEST_URL_ENV] = server.url;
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
