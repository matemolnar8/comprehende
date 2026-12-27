import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "vite-plus/test";
import { findPackageRoot } from "../package-root.ts";
import { reviewJsonSchemaText } from "./review.ts";
import { skillPaths } from "./skill-paths.ts";

describe("review JSON Schema", () => {
  it("matches the committed file", async () => {
    const committed = await readFile(skillPaths(findPackageRoot()).canonicalSchema, "utf8");
    assert.equal(committed, reviewJsonSchemaText());
  });
});
