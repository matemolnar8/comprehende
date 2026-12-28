import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { EXAMPLE_TEMPLATE_PARENT_ENV } from "./example-repo.ts";

/**
 * Own one run-scoped temp parent for worker-cached example repos. Vitest stops forks workers
 * with SIGTERM, which skips `process.on("exit")`, so global teardown removes all worker templates.
 */
export default async function globalSetup(): Promise<() => Promise<void>> {
  const parent = await mkdtemp(join(tmpdir(), "comprehende-example-template-"));
  process.env[EXAMPLE_TEMPLATE_PARENT_ENV] = parent;
  return async () => {
    delete process.env[EXAMPLE_TEMPLATE_PARENT_ENV];
    await rm(parent, { recursive: true, force: true });
  };
}
