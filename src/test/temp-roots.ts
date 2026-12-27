import { rmSync } from "node:fs";
import { afterAll } from "vite-plus/test";

/** Folders to delete after the tests of the calling file. Call it at the top level. */
export function tempRoots(): string[] {
  const roots: string[] = [];
  afterAll(() => {
    for (const root of roots) rmSync(root, { recursive: true, force: true });
  });
  return roots;
}
