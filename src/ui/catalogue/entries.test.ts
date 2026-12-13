import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "vite-plus/test";
import { findPackageRoot } from "../../package-root.ts";
import { CATALOGUE_ENTRIES } from "./entries.ts";

describe("UI component catalogue manifest", () => {
  it("lists unique entries with valid source paths and usage rules", () => {
    const root = findPackageRoot();
    const seen = new Set<string>();
    for (const entry of CATALOGUE_ENTRIES) {
      assert.equal(seen.has(entry.id), false, `duplicate catalogue id: ${entry.id}`);
      seen.add(entry.id);
      assert.ok(entry.name.trim().length > 0, `${entry.id} missing name`);
      assert.ok(entry.whenToUse.length > 0, `${entry.id} missing whenToUse`);
      assert.ok(entry.whenNotToUse.length > 0, `${entry.id} missing whenNotToUse`);
      assert.ok(
        existsSync(join(root, entry.sourcePath)),
        `${entry.id} sourcePath does not exist: ${entry.sourcePath}`,
      );
    }
  });
});
